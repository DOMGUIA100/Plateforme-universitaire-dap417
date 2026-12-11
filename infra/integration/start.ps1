<#
  Pile d'intégration de bout en bout (lot M1, étape 5) :
    interface -> API Gateway -> Authentification (RS256) + Étudiants et Inscriptions (M2) -> PostgreSQL.

  1. Récupère la dernière version de la branche membre-2 dans .integration/membre-2 (copie de travail git séparée).
  2. Y applique patches/membre-2-jwks-rs256.patch (vérification RS256 par le JWKS), sauf si M2 l'a déjà intégré.
  3. Lance docker-compose.yml + compose.m2.yml : un seul jeton, celui de POST /api/auth/login, sert partout.

  Utilisation :  .\infra\integration\start.ps1          (démarre ou met à jour)
                 .\infra\integration\start.ps1 -NoBuild (redémarre avec les images déjà construites :
                                                         aucun téléchargement, utile avec une connexion faible)
                 .\infra\integration\start.ps1 -Down    (arrête ; -Down -Purge efface aussi la base)
  Puis :         cd frontend/front-App ; npm run start:gateway
  Variables utiles (.env ou session) : GATEWAY_PORT (8080 par défaut), POSTGRES_PORT, CORS_ALLOWED_ORIGINS.
#>
param([switch]$Down, [switch]$Purge, [switch]$NoBuild)
$ErrorActionPreference = 'Stop'

$root = (git rev-parse --show-toplevel).Trim()
$worktree = Join-Path $root '.integration/membre-2'
$patch = Join-Path $PSScriptRoot 'patches/membre-2-jwks-rs256.patch'
$files = @('-f', (Join-Path $root 'docker-compose.yml'), '-f', (Join-Path $PSScriptRoot 'compose.m2.yml'))

# Docker écrit sa progression sur stderr : sous PowerShell 5.1 ce n'est pas une erreur, seul le code de retour compte.
function Invoke-Native([scriptblock]$command, [string]$what) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try { & $command 2>&1 | ForEach-Object { "$_" } } finally { $ErrorActionPreference = $previous }
  if ($LASTEXITCODE -ne 0) { throw "$what a échoué (code $LASTEXITCODE)." }
}

if ($Down) {
  $extra = @(); if ($Purge) { $extra = @('--volumes') }
  Invoke-Native { docker compose @files down @extra } 'docker compose down'
  return
}

if ($NoBuild) {
  # Aucun accès réseau : ni git fetch ni téléchargement Maven. Les images doivent déjà exister sur la machine.
  $tag = if ($env:IMAGE_TAG) { $env:IMAGE_TAG } else { 'dev' }
  $missing = @('api-gateway', 'auth-service', 'student-service', 'enrollment-service') |
    Where-Object { -not (docker images -q "dap417/${_}:$tag") }
  if ($missing) {
    throw "Images absentes ($($missing -join ', ') en version $tag) : lancer une fois start.ps1 sans -NoBuild."
  }
  Write-Host "Images déjà construites ($tag) : démarrage sans compilation."
  Invoke-Native { docker compose @files up -d --no-build } 'docker compose up'
} else {
  # 1. Code de M2
  git -C $root fetch --quiet origin membre-2
  if (-not (Test-Path $worktree)) {
    git -C $root worktree add --quiet --detach $worktree origin/membre-2
  }
  git -C $worktree reset --quiet --hard origin/membre-2
  Write-Host "Branche membre-2 : $((git -C $worktree log -1 --format='%h %s').Trim())"

  # 2. Vérification RS256 (correctif proposé à M2)
  $previous = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  git -C $worktree apply --check $patch 2>$null; $applicable = $LASTEXITCODE -eq 0
  git -C $worktree apply --reverse --check $patch 2>$null; $alreadyThere = $LASTEXITCODE -eq 0
  $ErrorActionPreference = $previous
  if ($applicable) {
    git -C $worktree apply $patch
    Write-Host 'Correctif RS256 appliqué à la copie de M2.'
  } elseif ($alreadyThere) {
    Write-Host 'Correctif RS256 déjà présent dans la branche membre-2.'
  } else {
    Write-Warning "Le correctif RS256 ne s'applique plus : la branche membre-2 a changé. Vérifier que ses services lisent JWT_JWK_SET_URI."
  }

  # Sous Windows, git extrait les scripts shell en CRLF : Linux les refuse (« required file not found »).
  Get-ChildItem $worktree -Recurse -Filter *.sh | ForEach-Object {
    $text = [IO.File]::ReadAllText($_.FullName)
    if ($text.Contains("`r`n")) { [IO.File]::WriteAllText($_.FullName, $text.Replace("`r`n", "`n")) }
  }

  # 3. Pile complète
  try {
    Invoke-Native { docker compose @files up -d --build } 'docker compose up'
  } catch {
    Write-Warning 'Compilation impossible (souvent une coupure réseau pendant les téléchargements Maven).'
    Write-Warning 'Relancer, ou réutiliser les images déjà construites : .\infra\integration\start.ps1 -NoBuild'
    throw
  }
}

$gatewayPort = if ($env:GATEWAY_PORT) { $env:GATEWAY_PORT } else { '8080' }
$ok = $false
for ($i = 0; $i -lt 90 -and -not $ok; $i++) {
  try {
    $health = Invoke-RestMethod "http://localhost:$gatewayPort/actuator/health" -TimeoutSec 2
    $ok = $health.status -eq 'UP'
  } catch { Start-Sleep 2 }
}
if (-not $ok) { Write-Warning "Gateway muette sur le port $gatewayPort (docker compose @files logs api-gateway)." ; return }

# Les services M2 démarrent après la base : on attend qu'ils répondent à travers la Gateway.
for ($i = 0; $i -lt 60; $i++) {
  try { Invoke-RestMethod "http://localhost:$gatewayPort/api/formations" -TimeoutSec 3 | Out-Null; break } catch { Start-Sleep 2 }
}
Write-Host "Gateway : http://localhost:$gatewayPort (comptes de démonstration : admin@univ.test, amina.manga@univ.test… / Demo2026!)"
Write-Host 'Ensuite : cd frontend/front-App ; npm run start:gateway'
