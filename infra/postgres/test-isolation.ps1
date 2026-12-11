<#
  Preuve de l'isolation SQL (cahier §4, §13.3) sur la pile « docker compose up ».

  Pour chacun des 6 utilisateurs :
    1. il crée, lit et supprime une table dans SON schéma : attendu « accepté » ;
    2. il tente de lire et de créer dans le schéma d'un AUTRE service : attendu « refusé » ;
    3. il tente de créer une table dans le schéma public : attendu « refusé ».

  Utilisation, depuis la racine du dépôt, la pile étant démarrée :
    .\infra\postgres\test-isolation.ps1
  Code de sortie 0 si toutes les vérifications passent, 1 sinon.
#>
$ErrorActionPreference = 'Stop'

$envFile = Join-Path $PSScriptRoot '..\..\.env'
$vars = @{}
if (Test-Path $envFile) {
  foreach ($line in Get-Content $envFile) {
    if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*)$') { $vars[$Matches[1]] = $Matches[2].Trim() }
  }
}
function Get-Var($name, $default) { if ($vars.ContainsKey($name)) { $vars[$name] } else { $default } }

$services = [ordered]@{
  auth_user         = @{ schema = 'schema_auth';          pass = Get-Var 'AUTH_DB_PASS' 'auth_dev_pass' }
  student_user      = @{ schema = 'schema_students';      pass = Get-Var 'STUDENT_DB_PASS' 'student_dev_pass' }
  enrollment_user   = @{ schema = 'schema_enrollments';   pass = Get-Var 'ENROLLMENT_DB_PASS' 'enrollment_dev_pass' }
  payment_user      = @{ schema = 'schema_payments';      pass = Get-Var 'PAYMENT_DB_PASS' 'payment_dev_pass' }
  result_user       = @{ schema = 'schema_results';       pass = Get-Var 'RESULT_DB_PASS' 'result_dev_pass' }
  notification_user = @{ schema = 'schema_notifications'; pass = Get-Var 'NOTIFICATION_DB_PASS' 'notification_dev_pass' }
}

function Invoke-AsUser($user, $pass, $sql) {
  # Connexion par le réseau Docker (-h postgres), comme les services : l'image officielle
  # fait confiance à localhost sans mot de passe, le réseau exige le mot de passe (scram-sha-256).
  # Un refus est un résultat attendu : sa sortie d'erreur ne doit pas arrêter le script (PowerShell 5.1).
  $ErrorActionPreference = 'Continue'
  $out = docker compose exec -T -e "PGPASSWORD=$pass" postgres `
    psql -h postgres -U $user -d university_db -v ON_ERROR_STOP=1 -qtAc $sql 2>&1
  return @{ ok = ($LASTEXITCODE -eq 0); out = (($out | ForEach-Object { "$_" }) -join ' ').Trim() }
}

$failures = 0
function Assert($label, $expectedOk, $result, $expectedError = 'permission denied') {
  # Un refus ne compte que s'il vient des droits (et non d'une table absente).
  $pass = if ($expectedOk) { $result.ok } else { (-not $result.ok) -and ($result.out -match $expectedError) }
  $verdict = if ($result.ok) { 'accepté' } else { 'refusé' }
  $mark = if ($pass) { 'OK ' } else { 'ECHEC'; $script:failures++ }
  Write-Host ("[{0}] {1} -> {2}" -f $mark, $label, $verdict)
  if (-not $pass) { Write-Host "       $($result.out)" }
}

# Une table témoin (avec une ligne) dans chaque schéma, créée par son propriétaire.
foreach ($user in $services.Keys) {
  $s = $services[$user]
  $r = Invoke-AsUser $user $s.pass "CREATE TABLE IF NOT EXISTS $($s.schema).isolation_seed(id int); TRUNCATE $($s.schema).isolation_seed; INSERT INTO $($s.schema).isolation_seed VALUES (1);"
  if (-not $r.ok) { Write-Host "Préparation impossible pour $user : $($r.out)"; exit 1 }
}

$names = @($services.Keys)
for ($i = 0; $i -lt $names.Count; $i++) {
  $user = $names[$i]
  $own = $services[$user].schema
  $pass = $services[$user].pass
  $other = $services[$names[($i + 1) % $names.Count]].schema

  Assert "$user crée/lit/supprime une table dans $own" $true `
    (Invoke-AsUser $user $pass "CREATE TABLE $own.isolation_probe(id int); INSERT INTO $own.isolation_probe VALUES (1); SELECT count(*) FROM $own.isolation_probe; DROP TABLE $own.isolation_probe;")
  Assert "$user lit le schéma $other" $false `
    (Invoke-AsUser $user $pass "SELECT count(*) FROM $other.isolation_seed;")
  Assert "$user crée une table dans $other" $false `
    (Invoke-AsUser $user $pass "CREATE TABLE $other.intrusion(id int);")
  Assert "$user crée une table dans public" $false `
    (Invoke-AsUser $user $pass "CREATE TABLE public.intrusion(id int);")
}

$wrong = Invoke-AsUser 'auth_user' 'mauvais-mot-de-passe' 'SELECT 1;'
Assert 'auth_user avec un mauvais mot de passe' $false $wrong 'password authentication failed'

foreach ($user in $services.Keys) {
  $s = $services[$user]
  $null = Invoke-AsUser $user $s.pass "DROP TABLE IF EXISTS $($s.schema).isolation_seed;"
}

Write-Host ''
if ($failures -eq 0) { Write-Host 'Isolation SQL vérifiée : toutes les vérifications passent.'; exit 0 }
Write-Host "$failures vérification(s) en échec."; exit 1
