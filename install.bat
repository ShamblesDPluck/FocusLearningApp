@echo off
chcp 65001 >nul
setlocal EnableExtensions DisableDelayedExpansion
title FocusFlow installieren
cd /d "%~dp0"

set "AUTO=0"
if /I "%~1"=="--auto" set "AUTO=1"
set "FOCUSFLOW_DIR=%CD%"

echo ============================================================
echo  FocusFlow - Installation
echo ============================================================
echo.

where node >nul 2>&1
if errorlevel 1 goto :no_node
where npm >nul 2>&1
if errorlevel 1 goto :no_npm

for /f "delims=" %%V in ('node -p "process.versions.node"') do set "NODE_VERSION=%%V"
for /f "tokens=1 delims=." %%V in ("%NODE_VERSION%") do set "NODE_MAJOR=%%V"
if not defined NODE_MAJOR set "NODE_MAJOR=0"
if %NODE_MAJOR% LSS 22 goto :old_node

echo Node.js %NODE_VERSION% gefunden.
echo.

if not exist "package.json" goto :no_project
if not exist "package-lock.json" goto :no_lock

echo [1/3] Abhängigkeiten installieren ...
rem better-sqlite3 enthält fertige Binärdateien für Windows. npm ruft trotzdem
rem node-gyp auf und verlangt dann Visual Studio. --ignore-scripts verhindert das.
call npm ci --ignore-scripts
if errorlevel 1 goto :install_failed

node -e "const D=require('better-sqlite3'); new D(':memory:').close()" >nul 2>&1
if errorlevel 1 goto :sqlite_failed

echo.
echo [2/3] Anwendung bauen ...
call npm run build
if errorlevel 1 goto :build_failed

echo.
echo [3/3] Datenordner vorbereiten ...
if not exist "data" mkdir "data"
if errorlevel 1 goto :data_failed

echo.
echo Installation erfolgreich abgeschlossen.
echo Starten mit start.bat.
echo.

if "%AUTO%"=="1" goto :finished

choice /C JN /N /M "Desktop-Verknüpfung für FocusFlow anlegen? [J/N]: "
if errorlevel 2 goto :finished

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $desktop=[Environment]::GetFolderPath('Desktop'); if(-not $desktop){throw 'Desktop-Ordner nicht gefunden.'}; $shell=New-Object -ComObject WScript.Shell; $link=$shell.CreateShortcut((Join-Path $desktop 'FocusFlow.lnk')); $link.TargetPath=Join-Path $env:FOCUSFLOW_DIR 'start.bat'; $link.WorkingDirectory=$env:FOCUSFLOW_DIR; $link.Description='FocusFlow lokal starten'; $link.Save()"
if errorlevel 1 (
  echo Hinweis: Die Desktop-Verknüpfung konnte nicht angelegt werden.
) else (
  echo Desktop-Verknüpfung wurde angelegt.
)

:finished
echo.
if "%AUTO%"=="0" pause
exit /b 0

:no_node
echo FEHLER: Node.js wurde nicht gefunden.
echo Installiere Node.js 24 LTS von https://nodejs.org und starte install.bat erneut.
goto :failed

:no_npm
echo FEHLER: npm wurde nicht gefunden.
echo Prüfe die Node.js-Installation und ob npm im PATH liegt.
goto :failed

:old_node
echo FEHLER: Node.js %NODE_VERSION% ist zu alt.
echo FocusFlow benötigt Node.js 22 oder neuer, empfohlen ist Node.js 24 LTS.
goto :failed

:no_project
echo FEHLER: package.json wurde nicht gefunden.
echo Lege install.bat in den FocusFlow-Projektordner.
goto :failed

:no_lock
echo FEHLER: package-lock.json wurde nicht gefunden.
echo Ohne Lockdatei ist keine reproduzierbare Installation möglich.
goto :failed

:install_failed
echo.
echo FEHLER: npm ci ist fehlgeschlagen.
echo Prüfe deine Internetverbindung und die Node.js-Version.
goto :failed

:sqlite_failed
echo.
echo FEHLER: Die Datenbank-Komponente better-sqlite3 lädt nicht.
echo Lösche den Ordner node_modules und führe install.bat erneut aus.
echo Bleibt der Fehler, installiere Node.js 24 LTS neu von https://nodejs.org.
goto :failed

:build_failed
echo.
echo FEHLER: Der Build ist fehlgeschlagen.
echo Prüfe die Meldungen oberhalb. Häufig hilft es, node_modules zu löschen und install.bat erneut auszuführen.
goto :failed

:data_failed
echo.
echo FEHLER: Der Datenordner konnte nicht angelegt werden.
echo Prüfe die Schreibrechte im Projektordner.
goto :failed

:failed
echo.
if "%AUTO%"=="0" pause
exit /b 1
