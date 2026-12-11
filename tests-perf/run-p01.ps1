<#
  Lance P01 (k6) contre la pile complète de infra/integration/start.ps1, à travers la Gateway.

  k6 tourne dans un conteneur du même réseau Docker que la Gateway : rien à installer.
  Pendant la préparation, les 500 comptes sont créés depuis UNE seule adresse (celle du conteneur k6) :
  la limite « 10 connexions par minute et par adresse » de la Gateway les bloquerait. Le script la relève
  le temps du test, puis la remet à sa valeur normale. La limite par utilisateur (20 requêtes/s) reste active.

  Utilisation :  .\tests-perf\run-p01.ps1                       (500 utilisateurs, palier de 3 min)
                 .\tests-perf\run-p01.ps1 -Users 50 -Hold 30s   (essai rapide)
  Résultats : tests-perf/results/p01-resultats.md (tableau) et p01-summary.json (toutes les mesures).
#>
param([int]$Users = 500, [string]$Hold = '3m')
$ErrorActionPreference = 'Stop'

$root = (git rev-parse --show-toplevel).Trim()
$files = @('-f', (Join-Path $root 'docker-compose.yml'), '-f', (Join-Path $root 'infra/integration/compose.m2.yml'))
$results = Join-Path $root 'tests-perf/results'
New-Item -ItemType Directory -Force $results | Out-Null

function Set-LoginLimit([string]$perMinute) {
  $env:RATE_LIMIT_LOGIN_PER_MINUTE = $perMinute
  $previous = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { docker compose @files up -d --no-build --wait api-gateway 2>&1 | Out-Null } finally { $ErrorActionPreference = $previous }
  if ($LASTEXITCODE -ne 0) { throw 'La Gateway ne redémarre pas : la pile est-elle lancée (infra/integration/start.ps1) ?' }
}

Write-Host 'Limite de connexion relevée pour la préparation des comptes…'
Set-LoginLimit '1000000'
try {
  $previous = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  docker run --rm --network dap417_default `
    -v "$(Join-Path $root 'tests-perf'):/scripts:ro" -v "${results}:/results" `
    -e BASE_URL=http://api-gateway:8080 -e USERS=$Users -e HOLD=$Hold `
    grafana/k6:1.4.2 run --quiet /scripts/p01-consultation.js 2>&1 | ForEach-Object { "$_" }
  $code = $LASTEXITCODE
  $ErrorActionPreference = $previous
} finally {
  Write-Host 'Limite de connexion remise à sa valeur normale.'
  Remove-Item Env:RATE_LIMIT_LOGIN_PER_MINUTE
  Set-LoginLimit '10'
}
# Code 99 : un seuil n'est pas respecté (le test a bien tourné).
if ($code -eq 99) { Write-Warning 'P01 : au moins un seuil est dépassé.' ; exit 1 }
if ($code -ne 0) { throw "k6 a échoué (code $code)." }
Write-Host "Résultats : $results\p01-resultats.md"
