@echo off
chcp 65001 >nul
setlocal EnableExtensions DisableDelayedExpansion
title FocusFlow beenden
cd /d "%~dp0"

set "FOCUSFLOW_DIR=%CD%"
set "PID_FILE=%CD%\data\focusflow.pid"

echo ============================================================
echo  FocusFlow beenden
echo ============================================================
echo.

if exist "%PID_FILE%" (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $id=[int]((Get-Content $env:PID_FILE -Raw).Trim()); $p=Get-Process -Id $id; if(-not ($p -and $p.ProcessName -eq 'node')){exit 0}; $c=Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $id); if($c -and $c.CommandLine -match 'dist-server[\\/]index\.js|server[\\/]index\.ts'){Stop-Process -Id $id -Force -ErrorAction Stop; exit 10}; exit 0"
  if errorlevel 10 goto :stopped_pid
)

rem Fallback: Prozess am Port 3000 suchen, aber nur FocusFlow beenden.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $listener=Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object -First 1; if(-not $listener){exit 0}; $id=$listener.OwningProcess; $p=Get-Process -Id $id; if(-not ($p -and $p.ProcessName -eq 'node')){exit 0}; $c=Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $id); if($c -and $c.CommandLine -match 'dist-server[\\/]index\.js|server[\\/]index\.ts'){Stop-Process -Id $id -Force -ErrorAction Stop; exit 10}; exit 0"
if errorlevel 10 goto :stopped_port

if exist "%PID_FILE%" (
  echo Eine veraltete PID-Datei wird aufgeräumt.
  del /q "%PID_FILE%" >nul 2>&1
)
echo FocusFlow läuft nicht.
timeout /t 2 /nobreak >nul
exit /b 0

:stopped_pid
timeout /t 1 /nobreak >nul
del /q "%PID_FILE%" >nul 2>&1
echo FocusFlow wurde beendet.
timeout /t 2 /nobreak >nul
exit /b 0

:stopped_port
timeout /t 1 /nobreak >nul
if exist "%PID_FILE%" del /q "%PID_FILE%" >nul 2>&1
echo FocusFlow wurde beendet.
timeout /t 2 /nobreak >nul
exit /b 0
