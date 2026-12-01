# Omnia 운영 DB 백업 → backups\omnia-YYYYMMDD-HHmm.dump  (pg_dump 사용자 지정 형식)
# 사용: 프로젝트 폴더에서  powershell -ExecutionPolicy Bypass -File deploy\backup.ps1
# 복원: docs\deploy.md 의 "백업과 복원" 참고
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$compose = @('compose', '-f', 'docker-compose.prod.yml')
$name = "omnia-$(Get-Date -Format 'yyyyMMdd-HHmm').dump"
New-Item -ItemType Directory -Force -Path backups | Out-Null

# 컨테이너 안에서 덤프 → 파일로 복사 (PowerShell 파이프를 거치지 않아 인코딩 문제가 없음)
& docker @compose exec -T db pg_dump -U omnia -d omnia -Fc -f /tmp/omnia-backup.dump
if ($LASTEXITCODE -ne 0) { throw "pg_dump 실패 (운영 컨테이너가 실행 중인지 확인하세요)" }
& docker @compose cp db:/tmp/omnia-backup.dump "backups/$name"
if ($LASTEXITCODE -ne 0) { throw "백업 파일 복사 실패" }
& docker @compose exec -T db rm -f /tmp/omnia-backup.dump | Out-Null

$size = [math]::Round((Get-Item "backups/$name").Length / 1KB, 1)
Write-Host "백업 완료: backups\$name ($size KB)"
