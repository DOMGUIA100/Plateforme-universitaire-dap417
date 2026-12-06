<#
  Pile d'intégration (lot M4, étape 5).
  - Récupère la dernière version de la branche de M2 dans .integration/membre-2 (copie de travail git séparée).
  - Lance Postgres, les services Étudiants (8082) et Inscriptions (8083) en mode JWT,
    et le WireMock de M2 qui simule Paiements et Notifications pour ces services.
  Les autres routes de l'API sont servies par Prism (docs/api : npm run mock).

  Utilisation :  .\infra\integration\start.ps1          (démarre ou met à jour)
                 .\infra\integration\start.ps1 -Down    (arrête ; -Down -Purge efface aussi la base)
#>
param([switch]$Down, [switch]$Purge)
$ErrorActionPreference = 'Stop'

$root = (git rev-parse --show-toplevel).Trim()
$worktree = Join-Path $root '.integration/membre-2'
$compose = Join-Path $worktree 'dap417-membre2/docker-compose.yml'
$override = Join-Path $PSScriptRoot 'compose.integration.yml'
$project = 'dap417-integration'

if ($Down) {
  $extra = @(); if ($Purge) { $extra = @('--volumes') }
  docker compose -p $project -f $compose -f $override down @extra
  return
}

git -C $root fetch --quiet origin membre-2
if (Test-Path $worktree) {
  git -C $worktree checkout --quiet --detach origin/membre-2
} else {
  git -C $root worktree add --quiet --detach $worktree origin/membre-2
}
# Sous Windows, git extrait les scripts shell en CRLF : Linux (conteneur Postgres) refuse alors
# de les exécuter (« cannot execute: required file not found »). On les remet en LF.
Get-ChildItem $worktree -Recurse -Filter *.sh | ForEach-Object {
  $text = [IO.File]::ReadAllText($_.FullName)
  if ($text.Contains("`r`n")) { [IO.File]::WriteAllText($_.FullName, $text.Replace("`r`n", "`n")) }
}
Write-Host "Branche membre-2 :$((git -C $worktree log -1 --format='%h %s').Trim())"

docker compose -p $project -f $compose -f $override up -d --build
if ($LASTEXITCODE -ne 0) { throw 'docker compose a échoué.' }

foreach ($port in 8082, 8083) {
  $ok = $false
  for ($i = 0; $i -lt 60 -and -not $ok; $i++) {
    try { $ok = (Invoke-RestMethod "http://localhost:$port/actuator/health" -TimeoutSec 2).status -eq 'UP' } catch { Start-Sleep 2 }
  }
  if ($ok) { Write-Host "Service sur le port $port : disponible" } else { Write-Warning "Service sur le port $port : pas de réponse (docker compose -p $project logs)" }
}
Write-Host ''
Write-Host 'Ensuite : cd docs/api ; npm run mock    puis    cd frontend/front-App ; npm run start:integration'
