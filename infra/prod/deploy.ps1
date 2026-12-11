<#
  Déploiement et retour arrière (lot M1, étape 7, cahier §13.3 et §13.4).

  Chaque version est un jeu d'images Docker étiquetées (dap417/auth-service:v1.0.0, dap417/frontend:v1.0.0…).
  Déployer une version = relancer les conteneurs sur ses images ; les données (volume PostgreSQL) sont conservées.
  Chaque déploiement réussi est noté dans infra/prod/deployments.log, pour savoir vers quoi revenir.

  Utilisation :
    .\infra\prod\deploy.ps1 -Tag v1.0.0 -Build     construit les images v1.0.0 puis les déploie
    .\infra\prod\deploy.ps1 -Tag v1.0.0            déploie des images v1.0.0 déjà construites (aucune compilation)
    .\infra\prod\deploy.ps1 -Rollback              revient à la version déployée avant la version actuelle
    .\infra\prod\deploy.ps1 -Status                version en service, conteneurs, historique
    .\infra\prod\deploy.ps1 -Down                  arrête (les données restent)
  -WithM2 ajoute les services Étudiants et Inscriptions (code préparé par infra/integration/start.ps1).
  Prérequis : .\infra\prod\init-secrets.ps1 (une fois).
#>
param(
  [string]$Tag,
  [switch]$Build,
  [switch]$Rollback,
  [switch]$Status,
  [switch]$Down,
  [switch]$WithM2
)
$ErrorActionPreference = 'Stop'

$root = (git rev-parse --show-toplevel).Trim()
$envFile = Join-Path $root '.env.prod'
$history = Join-Path $PSScriptRoot 'deployments.log'
$files = @('-f', (Join-Path $root 'docker-compose.yml'), '-f', (Join-Path $root 'docker-compose.prod.yml'))
if ($WithM2) {
  if (-not (Test-Path (Join-Path $root '.integration/membre-2/dap417-membre2'))) {
    throw 'Code de M2 absent : lancer d''abord .\infra\integration\start.ps1 (récupère membre-2 et applique le correctif RS256).'
  }
  $files += @('-f', (Join-Path $root 'infra/integration/compose.m2.yml'), '-f', (Join-Path $PSScriptRoot 'compose.m2.prod.yml'))
}
# Projet distinct de la pile de développement (dap417) : volumes, réseau et conteneurs séparés.
$compose = @('compose', '-p', 'dap417-prod', '--env-file', $envFile) + $files

# Docker écrit sa progression sur stderr : sous PowerShell 5.1 ce n'est pas une erreur, seul le code de retour compte.
function Invoke-Docker([string[]]$arguments, [string]$what, [int]$shown = 3) {
  $previous = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $output = @(& docker @arguments 2>&1 | ForEach-Object { "$_" }) } finally { $ErrorActionPreference = $previous }
  if ($LASTEXITCODE -ne 0) {
    # Les dernières lignes de Docker donnent la cause (image introuvable, téléchargement interrompu, port pris…).
    $output | Select-Object -Last 25 | ForEach-Object { Write-Host $_ }
    throw "$what a échoué (code $LASTEXITCODE). Un téléchargement interrompu se règle en relançant la commande."
  }
  $output | Select-Object -Last $shown | ForEach-Object { Write-Host $_ }
}

function Get-History {
  if (-not (Test-Path $history)) { return @() }
  @(Get-Content $history | Where-Object { $_ -match '\S' } | ForEach-Object { ($_ -split "`t")[1] })
}

if (-not (Test-Path $envFile)) { throw '.env.prod absent : lancer d''abord .\infra\prod\init-secrets.ps1.' }
$settings = @{}
Get-Content $envFile | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } | ForEach-Object { $settings[$Matches[1]] = $Matches[2] }
$httpsPort = if ($settings['HTTPS_PORT']) { $settings['HTTPS_PORT'] } else { '443' }

if ($Down) { Invoke-Docker ($compose + @('down')) 'docker compose down'; return }

if ($Status) {
  $deployed = Get-History
  Write-Host "Version en service : $(if ($deployed) { $deployed[-1] } else { 'aucune' })"
  Invoke-Docker ($compose + @('ps', '--format', 'table {{.Service}}\t{{.Image}}\t{{.Status}}')) 'docker compose ps' 100
  if (Test-Path $history) { Write-Host ''; Write-Host 'Historique :'; Get-Content $history | Select-Object -Last 10 }
  return
}

if ($Rollback) {
  $deployed = Get-History
  if ($deployed.Count -lt 1) { throw 'Aucun déploiement dans l''historique : rien vers quoi revenir.' }
  $current = $deployed[-1]
  $previous = $deployed | Where-Object { $_ -ne $current } | Select-Object -Last 1
  if (-not $previous) { throw "Seule la version $current a été déployée : pas de version précédente." }
  $Tag = $previous
  Write-Host "Retour arrière : $current -> $Tag"
}

if (-not $Tag) { throw 'Préciser -Tag vX.Y.Z (ou -Rollback, -Status, -Down).' }
if ($Tag -notmatch '^v\d+\.\d+\.\d+([-.][0-9A-Za-z.]+)?$') { throw "Étiquette « $Tag » : format attendu vX.Y.Z (cahier §13.1)." }

# La variable de la session l'emporte sur .env.prod : toutes les images prennent cette étiquette.
$env:IMAGE_TAG = $Tag

if ($Build) {
  Write-Host "Construction des images $Tag…"
  Invoke-Docker ($compose + @('build')) 'docker compose build'
}

# Un déploiement sans -Build ne doit jamais compiler en silence : toutes les images de la version doivent exister.
$images = (& docker @compose config --images) | Where-Object { $_ -like "*:$Tag" }
$missing = @($images | Where-Object { -not (docker image ls -q $_) })
if ($missing.Count -gt 0) {
  throw "Images absentes pour $Tag : $($missing -join ', '). Relancer avec -Build, ou choisir une version construite."
}

Invoke-Docker ($compose + @('up', '-d', '--no-build', '--wait', '--wait-timeout', '180')) 'docker compose up'

# Vérification de bout en bout : HTTPS, redirection HTTP, API à travers la Gateway.
$base = "https://localhost:$httpsPort"
$page = (curl.exe -ks -o NUL -w '%{http_code}' "$base/connexion")
$api = (curl.exe -ks -o NUL -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "$base/api/auth/login")
if ($page -ne '200' -or $api -ne '422') {
  throw "Vérification échouée ($base/connexion : $page ; /api/auth/login : $api, attendu 200 et 422). Voir : docker compose logs."
}

Add-Content -Path $history -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')`t$Tag" -Encoding UTF8
Write-Host "Version $Tag en service sur $base (interface 200, API 422 sur une connexion vide : la chaîne Nginx -> Gateway -> Authentification répond)."
