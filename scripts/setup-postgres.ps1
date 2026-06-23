param(
  [string]$PostgresUser = "postgres",
  [Parameter(Mandatory = $true)]
  [string]$PostgresPassword,
  [string]$DatabaseName = "assist",
  [string]$AppUser = "assist",
  [string]$AppPassword = "assist",
  [string]$HostName = "localhost",
  [int]$Port = 5432
)

$ErrorActionPreference = "Stop"

$psql = "C:\Program Files\PostgreSQL\15\bin\psql.exe"
if (-not (Test-Path -LiteralPath $psql)) {
  throw "psql.exe not found at $psql"
}

$env:PGPASSWORD = $PostgresPassword

$connectionTest = & $psql -h $HostName -p $Port -U $PostgresUser -d postgres -tAc "SELECT 1;" 2>&1
if ($LASTEXITCODE -ne 0 -or $connectionTest.Trim() -ne "1") {
  throw @"
Unable to connect to PostgreSQL as '$PostgresUser'.

Use the real PostgreSQL admin password, not the placeholder text.
Example:
  .\scripts\setup-postgres.ps1 -PostgresPassword "your_actual_password"

Original psql output:
$connectionTest
"@
}

$userExists = & $psql -h $HostName -p $Port -U $PostgresUser -d postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname = '$AppUser';"
if ($LASTEXITCODE -ne 0) {
  throw "Could not check whether role '$AppUser' exists."
}

if (($userExists | Out-String).Trim() -ne "1") {
  & $psql -h $HostName -p $Port -U $PostgresUser -d postgres -c "CREATE ROLE $AppUser LOGIN PASSWORD '$AppPassword';"
}

$dbExists = & $psql -h $HostName -p $Port -U $PostgresUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$DatabaseName';"
if ($LASTEXITCODE -ne 0) {
  throw "Could not check whether database '$DatabaseName' exists."
}

if (($dbExists | Out-String).Trim() -ne "1") {
  & $psql -h $HostName -p $Port -U $PostgresUser -d postgres -c "CREATE DATABASE $DatabaseName OWNER $AppUser;"
}

& $psql -h $HostName -p $Port -U $PostgresUser -d postgres -c "GRANT ALL PRIVILEGES ON DATABASE $DatabaseName TO $AppUser;"

Write-Host "PostgreSQL is ready for ASSIST."
Write-Host "DATABASE_URL=postgresql://${AppUser}:${AppPassword}@${HostName}:${Port}/${DatabaseName}"
