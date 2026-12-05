$ErrorActionPreference = "Stop"
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build -d
docker compose ps
Write-Host "Student Service : http://localhost:8082/actuator/health"
Write-Host "Enrollment Service : http://localhost:8083/actuator/health"
