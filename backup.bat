@echo off
chcp 65001 >nul
setlocal EnableExtensions DisableDelayedExpansion
title FocusFlow Backup
cd /d "%~dp0"

set "FOCUSFLOW_DIR=%CD%"
set "PID_FILE=%CD%\data\focusflow.pid"

echo ============================================================
echo  FocusFlow Backup
echo ============================================================
echo.

if not exist "data\focusflow.db" goto :no_data

rem Bevorzugt: konsistente Online-Sicherung über better-sqlite3.
if exist "scripts\backup.ts" if exist "node_modules\.bin\tsx.cmd" goto :online_backup
goto :api_or_fallback

:online_backup
echo Erstelle konsistente SQLite-Sicherung ...
call "node_modules\.bin\tsx.cmd" "scripts\backup.ts"
if errorlevel 1 goto :failed
echo.
if /I "%~1"=="--no-pause" exit /b 0
pause
exit /b 0

:api_or_fallback
rem Falls das lokale Werkzeug fehlt, kann die laufende Backup-API genutzt werden.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; try{$r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 2; if($r.StatusCode -eq 200){exit 10}}catch{}; exit 0"
if errorlevel 10 goto :api_backup

:offline_fallback
echo Hinweis: Das lokale Backup-Werkzeug ist nicht installiert.
echo Führe install.bat aus, um eine konsistente Online-Sicherung zu ermöglichen.
echo.
echo Da FocusFlow nicht läuft, wird data\ inklusive WAL-Dateien als Notfallsicherung gepackt.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $stamp=Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'; $dest=Join-Path $env:FOCUSFLOW_DIR ('backup\FocusFlow-Notfall-' + $stamp + '.zip'); New-Item -ItemType Directory -Force -Path (Join-Path $env:FOCUSFLOW_DIR 'backup') | Out-Null; Compress-Archive -Path (Join-Path $env:FOCUSFLOW_DIR 'data\*') -DestinationPath $dest -Force; Write-Host ('Notfallsicherung erstellt: ' + $dest)"
if errorlevel 1 goto :failed
echo.
if /I "%~1"=="--no-pause" exit /b 0
pause
exit /b 0

:api_backup
echo Nutze die laufende Backup-API ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $r=Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:3000/api/backups'; if(-not $r.backup.id){throw 'Die API hat keine Backup-ID geliefert.'}; $stamp=Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'; $source=Join-Path $env:FOCUSFLOW_DIR ('data\backups\' + $r.backup.id); $dest=Join-Path $env:FOCUSFLOW_DIR ('backup\FocusFlow-Backup-' + $stamp); New-Item -ItemType Directory -Force -Path (Join-Path $env:FOCUSFLOW_DIR 'backup') | Out-Null; Copy-Item -Path $source -Destination $dest -Recurse -Force; Write-Host ('Backup erstellt: ' + $dest)"
if errorlevel 1 goto :failed
echo.
if /I "%~1"=="--no-pause" exit /b 0
pause
exit /b 0

:no_data
echo Es wurde keine FocusFlow-Datenbank gefunden.
echo Starte FocusFlow zuerst einmal über start.bat.
echo.
if /I "%~1"=="--no-pause" exit /b 1
pause
exit /b 1

:failed
echo.
echo FEHLER: Das Backup konnte nicht erstellt werden.
echo Prüfe die Meldung oberhalb und ob genügend Speicherplatz frei ist.
echo.
if /I "%~1"=="--no-pause" exit /b 1
pause
exit /b 1
