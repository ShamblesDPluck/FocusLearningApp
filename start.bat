@echo off
chcp 65001 >nul
setlocal EnableExtensions DisableDelayedExpansion
title FocusFlow starten
cd /d "%~dp0"

set "FOCUSFLOW_DIR=%CD%"
set "PID_FILE=%CD%\data\focusflow.pid"
set "LOG_FILE=%CD%\data\server.log"
set "ERR_FILE=%CD%\data\server.err.log"

if not exist "node_modules\better-sqlite3\package.json" goto :need_install
if not exist "dist\index.html" goto :need_install
if not exist "dist-server\index.js" goto :need_install
goto :ready

:need_install
echo Installation oder Build fehlt. install.bat wird ausgeführt ...
echo.
call "%~dp0install.bat" --auto
if errorlevel 1 goto :install_failed

:ready
if not exist "data" mkdir "data"
if errorlevel 1 goto :data_failed

echo ============================================================
echo  FocusFlow starten
echo ============================================================
echo.

rem Läuft bereits eine von FocusFlow gestartete Instanz?
if exist "%PID_FILE%" (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; if(-not (Test-Path $env:PID_FILE)){exit 0}; $id=[int]((Get-Content $env:PID_FILE -Raw).Trim()); $p=Get-Process -Id $id; if($p -and $p.ProcessName -eq 'node'){try{$r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 2; if($r.StatusCode -eq 200){exit 10}}catch{}}; exit 0"
  if errorlevel 10 goto :already_running
  echo Veraltete PID-Datei gefunden und entfernt.
  del /q "%PID_FILE%" >nul 2>&1
)

rem Ist Port 3000 durch einen anderen Prozess belegt?
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $c=New-Object System.Net.Sockets.TcpClient; try{$a=$c.BeginConnect('127.0.0.1',3000,$null,$null); if(-not $a.AsyncWaitHandle.WaitOne(800)){exit 0}; $c.EndConnect($a); exit 10}catch{exit 0}finally{$c.Close()}"
if errorlevel 10 goto :port_busy

echo Server wird im Hintergrund gestartet ...
set "NODE_ENV=production"
set "PORT=3000"
set "FOCUSFLOW_DATA_DIR=%CD%\data"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $env:NODE_ENV='production'; $env:PORT='3000'; $env:FOCUSFLOW_DATA_DIR=Join-Path $env:FOCUSFLOW_DIR 'data'; Start-Process -FilePath 'cmd.exe' -ArgumentList '/d','/c','npm start' -WorkingDirectory $env:FOCUSFLOW_DIR -WindowStyle Hidden -RedirectStandardOutput (Join-Path $env:FOCUSFLOW_DIR 'data\server.log') -RedirectStandardError (Join-Path $env:FOCUSFLOW_DIR 'data\server.err.log') | Out-Null"
if errorlevel 1 goto :start_failed

echo Warte auf http://localhost:3000 ...
for /L %%I in (1,1,40) do (
  timeout /t 1 /nobreak >nul
  call :check_started
  if not errorlevel 1 goto :open_browser
)

echo.
echo FEHLER: Der Server wurde nicht rechtzeitig erreichbar.
echo Prüfe %ERR_FILE% und %LOG_FILE%.
goto :start_failed

:check_started
if not exist "%PID_FILE%" exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $id=[int]((Get-Content $env:PID_FILE -Raw).Trim()); $p=Get-Process -Id $id; if(-not ($p -and $p.ProcessName -eq 'node')){exit 0}; try{$r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 2; if($r.StatusCode -eq 200){exit 10}}catch{}; exit 0"
if errorlevel 10 exit /b 0
exit /b 1

:open_browser
echo FocusFlow läuft.
start "" "http://localhost:3000"
echo Der Browser wurde geöffnet. Dieses Fenster kann geschlossen werden.
timeout /t 2 /nobreak >nul
exit /b 0

:already_running
echo FocusFlow läuft bereits.
start "" "http://localhost:3000"
echo Der Browser wurde geöffnet.
timeout /t 2 /nobreak >nul
exit /b 0

:port_busy
echo FEHLER: Port 3000 ist bereits durch ein anderes Programm belegt.
echo Beende das Programm oder führe stop.bat aus, falls es sich um FocusFlow handelt.
echo.
pause
exit /b 1

:install_failed
echo.
echo FEHLER: Die automatische Installation ist fehlgeschlagen.
echo Bitte install.bat manuell ausführen und die Meldungen prüfen.
echo.
pause
exit /b 1

:data_failed
echo FEHLER: Der Datenordner konnte nicht angelegt werden.
echo Prüfe die Schreibrechte im Projektordner.
echo.
pause
exit /b 1

:start_failed
echo.
echo Der Start ist fehlgeschlagen. Letzte Servermeldungen:
if exist "%ERR_FILE%" powershell -NoProfile -Command "Get-Content $env:ERR_FILE -Tail 15"
if exist "%LOG_FILE%" powershell -NoProfile -Command "Get-Content $env:LOG_FILE -Tail 15"
echo.
pause
exit /b 1
