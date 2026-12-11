<#
  Secrets de production (lot M1, étape 7), à lancer UNE fois sur la machine de déploiement :
    - infra/prod/secrets/tls.crt et tls.key : certificat HTTPS auto-signé (365 jours) ;
    - infra/prod/secrets/jwt-private-key.pem : clé RSA 2048 des JWT (PEM PKCS#8), lue par le service Authentification ;
    - .env.prod : mots de passe des 6 utilisateurs PostgreSQL et secrets partagés, tirés au hasard.
  Rien de tout cela n'est commité (.gitignore). OpenSSL tourne dans un conteneur : rien à installer.

  Utilisation :  .\infra\prod\init-secrets.ps1                                   (https://localhost)
                 .\infra\prod\init-secrets.ps1 -HostName dap417.univ-douala.cm   (nom public du serveur)
                 .\infra\prod\init-secrets.ps1 -HttpsPort 8443 -HttpPort 8088    (ports 80/443 déjà pris)
  -Force remplace des secrets existants : les mots de passe de la base ne valent que pour un volume NEUF
  (docker compose down -v efface les données) ; une nouvelle clé JWT déconnecte tout le monde.
#>
param(
  [string]$HostName = 'localhost',
  [int]$HttpsPort = 443,
  [int]$HttpPort = 80,
  [switch]$Force
)
$ErrorActionPreference = 'Stop'

$root = (git rev-parse --show-toplevel).Trim()
$secrets = Join-Path $root 'infra/prod/secrets'
$envFile = Join-Path $root '.env.prod'

function New-Secret([int]$bytes = 32) {
  $buffer = New-Object byte[] $bytes
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buffer)
  ($buffer | ForEach-Object { $_.ToString('x2') }) -join ''
}

function Invoke-OpenSsl([string[]]$arguments) {
  $previous = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { docker run --rm -v "${secrets}:/out" alpine/openssl @arguments 2>&1 | ForEach-Object { "$_" } | Out-Null }
  finally { $ErrorActionPreference = $previous }
  if ($LASTEXITCODE -ne 0) { throw "openssl a échoué (code $LASTEXITCODE) : Docker Desktop est-il démarré ?" }
}

New-Item -ItemType Directory -Force $secrets | Out-Null

# 1. Certificat HTTPS auto-signé (remplacer par un certificat d'autorité pour un vrai nom public).
if ($Force -or -not (Test-Path (Join-Path $secrets 'tls.crt'))) {
  $san = 'DNS:localhost,IP:127.0.0.1'
  if ($HostName -ne 'localhost') {
    $kind = if ($HostName -match '^\d{1,3}(\.\d{1,3}){3}$') { 'IP' } else { 'DNS' }
    $san = "${kind}:$HostName,$san"
  }
  Invoke-OpenSsl @('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-sha256',
    '-subj', "/CN=$HostName/O=Universite de Douala/OU=DAP 417", '-addext', "subjectAltName=$san",
    '-keyout', '/out/tls.key', '-out', '/out/tls.crt')
  Write-Host "Certificat HTTPS créé pour $HostName ($san)."
} else { Write-Host 'Certificat HTTPS : déjà présent (-Force pour le remplacer).' }

# 2. Clé privée des JWT (PKCS#8, format attendu par le service Authentification).
if ($Force -or -not (Test-Path (Join-Path $secrets 'jwt-private-key.pem'))) {
  Invoke-OpenSsl @('genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', '/out/jwt-private-key.pem')
  # Lisible par l'utilisateur sans privilèges du conteneur (uid 10001) ; le dossier secrets reste à protéger.
  docker run --rm -v "${secrets}:/out" --entrypoint chmod alpine/openssl 644 /out/jwt-private-key.pem | Out-Null
  Write-Host 'Clé JWT créée.'
} else { Write-Host 'Clé JWT : déjà présente (-Force pour la remplacer).' }

# 3. Mots de passe et secrets partagés.
if ($Force -or -not (Test-Path $envFile)) {
  $origin = if ($HttpsPort -eq 443) { "https://$HostName" } else { "https://${HostName}:$HttpsPort" }
  $demoPassword = 'Demo-' + (New-Secret 6)
  $lines = @(
    "# Production DAP 417 : créé par infra/prod/init-secrets.ps1 le $(Get-Date -Format 'dd/MM/yyyy HH:mm'). NE JAMAIS COMMITER.",
    '',
    '# Adresse publique de l''interface (CORS de la Gateway) et ports publiés par Nginx',
    "PUBLIC_ORIGIN=$origin",
    "HTTP_PORT=$HttpPort",
    "HTTPS_PORT=$HttpsPort",
    '',
    '# PostgreSQL : un mot de passe par utilisateur (lus au PREMIER démarrage d''un volume vide)',
    "POSTGRES_PASSWORD=$(New-Secret)",
    "AUTH_DB_PASS=$(New-Secret)",
    "STUDENT_DB_PASS=$(New-Secret)",
    "ENROLLMENT_DB_PASS=$(New-Secret)",
    "PAYMENT_DB_PASS=$(New-Secret)",
    "RESULT_DB_PASS=$(New-Secret)",
    "NOTIFICATION_DB_PASS=$(New-Secret)",
    '',
    '# Secrets partagés entre services',
    "INTERNAL_SERVICE_TOKEN=$(New-Secret)",
    "PAYMENT_CALLBACK_SECRET=$(New-Secret)",
    '',
    '# Comptes de démonstration (un par rôle, dont admin@univ.test) : utiles pour la soutenance,',
    '# avec ce mot de passe tiré au hasard. Mettre false une fois les vrais comptes administrateurs en place.',
    'AUTH_DEMO_ACCOUNTS=true',
    "AUTH_DEMO_PASSWORD=$demoPassword"
  )
  [IO.File]::WriteAllText($envFile, ($lines -join "`n") + "`n", (New-Object Text.UTF8Encoding($false)))
  Write-Host ".env.prod créé. Mot de passe des comptes de démonstration : $demoPassword"
} else { Write-Host '.env.prod : déjà présent (-Force pour le remplacer).' }

Write-Host ''
Write-Host 'Ensuite : .\infra\prod\deploy.ps1 -Tag v1.0.0 -Build'
