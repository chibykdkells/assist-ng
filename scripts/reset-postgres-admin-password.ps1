param(
  [Parameter(Mandatory = $true)]
  [string]$NewPostgresPassword,
  [string]$ServiceName = "postgresql-x64-15",
  [string]$DataDirectory = "C:\Program Files\PostgreSQL\15\data",
  [string]$PostgresUser = "postgres",
  [string]$HostName = "localhost",
  [int]$Port = 5432
)

$ErrorActionPreference = "Stop"

$psql = "C:\Program Files\PostgreSQL\15\bin\psql.exe"
$pgCtl = "C:\Program Files\PostgreSQL\15\bin\pg_ctl.exe"
$pgHba = Join-Path $DataDirectory "pg_hba.conf"
$backup = Join-Path $DataDirectory ("pg_hba.conf.assist-backup-" + (Get-Date -Format "yyyyMMddHHmmss"))

if (-not (Test-Path -LiteralPath $psql)) {
  throw "psql.exe not found at $psql"
}

if (-not (Test-Path -LiteralPath $pgCtl)) {
  throw "pg_ctl.exe not found at $pgCtl"
}

if (-not (Test-Path -LiteralPath $pgHba)) {
  throw "pg_hba.conf not found at $pgHba"
}

Copy-Item -LiteralPath $pgHba -Destination $backup -Force

try {
  $content = Get-Content -LiteralPath $pgHba
  $updated = foreach ($line in $content) {
    if ($line -match '^\s*host\s+all\s+all\s+127\.0\.0\.1/32\s+\S+') {
      "host    all             all             127.0.0.1/32            trust"
    } elseif ($line -match '^\s*host\s+all\s+all\s+::1/128\s+\S+') {
      "host    all             all             ::1/128                 trust"
    } else {
      $line
    }
  }

  Set-Content -LiteralPath $pgHba -Value $updated -Encoding ASCII
  & $pgCtl reload -D $DataDirectory
  if ($LASTEXITCODE -ne 0) {
    Restart-Service -Name $ServiceName -Force
  }
  Start-Sleep -Seconds 3

  & $psql -h $HostName -p $Port -U $PostgresUser -d postgres -w -c "ALTER USER $PostgresUser WITH PASSWORD '$NewPostgresPassword';"
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to reset PostgreSQL admin password."
  }
}
finally {
  Copy-Item -LiteralPath $backup -Destination $pgHba -Force
  & $pgCtl reload -D $DataDirectory
  if ($LASTEXITCODE -ne 0) {
    Restart-Service -Name $ServiceName -Force
  }
}

Write-Host "PostgreSQL admin password reset complete."
Write-Host "You can now run:"
Write-Host ".\scripts\setup-postgres.ps1 -PostgresPassword `"$NewPostgresPassword`""
