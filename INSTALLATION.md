# FocusFlow installieren

## Voraussetzungen

- Windows 10 oder Windows 11 (64 Bit)
- Node.js **24 LTS** inklusive npm
- Ein aktueller Browser (Chrome, Edge oder Firefox)
- Schreibrechte im Projektordner für `data/`

Node.js für Windows von der offiziellen Seite installieren: <https://nodejs.org/>. Prüfe danach in einer neuen Eingabeaufforderung:

```bat
node --version
npm --version
```

`node --version` muss mit `v24` beginnen.

## Installation mit install.bat

1. Den FocusFlow-Projektordner an einen dauerhaften Ort kopieren, zum Beispiel `C:\FocusFlow`. Keine Administratorrechte und kein Systemordner sind nötig.
2. `install.bat` doppelklicken.
3. Das Skript prüft Node.js und npm, installiert die Abhängigkeiten aus `package-lock.json` und erstellt den Produktionsbuild.

Für die Installation ist **kein Visual Studio und kein C++-Compiler** nötig. `install.bat` ruft `npm ci --ignore-scripts` auf, weil `better-sqlite3` fertige Binärdateien für Windows mitbringt, npm aber sonst `node-gyp` und damit Visual Studio verlangt.
4. Warten, bis die Erfolgsmeldung erscheint. Bei einem Fehler bleibt das Fenster mit der Fehlermeldung offen.
5. `start.bat` ausführen. Der Standardbrowser öffnet `http://localhost:3000`.

Falls Windows SmartScreen warnt, weil die Batchdatei aus dem Internet stammt: Datei prüfen und mit **Weitere Informationen → Trotzdem ausführen** starten. Die Skripte führen ausschließlich lokale npm-Befehle aus.

### Desktop-Verknüpfung

`install.bat` kann eine Verknüpfung zu `start.bat` auf dem Desktop anlegen. Alternativ:

1. Rechtsklick auf `start.bat`.
2. **Senden an → Desktop (Verknüpfung erstellen)**.
3. Die Verknüpfung umbenennen, zum Beispiel in **FocusFlow**.

### Automatischer Start mit Windows

Autostart ist optional. Lege dazu eine Verknüpfung zu `start.bat` in folgendem Ordner ab:

```text
%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup
```

FocusFlow startet dann den lokalen Server im Hintergrund und öffnet den Browser. Wenn du das nicht möchtest, starte die App nur bei Bedarf über die Desktop-Verknüpfung.

## Manuelle Installation

Im Projektordner eine Eingabeaufforderung öffnen:

```bat
npm ci --ignore-scripts
npm run build
set NODE_ENV=production
npm start
```

- `npm ci --ignore-scripts` installiert exakt die Versionen aus `package-lock.json`. Der Zusatz verhindert den Compiler-Aufruf von `better-sqlite3`; die fertige Binärdatei liegt bereits im Paket.
- `npm run build` erstellt die Oberfläche in `dist/` und den Server in `dist-server/`.
- `set NODE_ENV=production` aktiviert den Produktionsmodus und Port 3000.
- `npm start` startet den lokalen Server. Die App ist unter `http://localhost:3000` erreichbar.

Ohne `NODE_ENV=production` verwendet der Server standardmäßig Port 3001. `start.bat` setzt die Variable automatisch.

### Entwicklung

```bat
npm run dev
```

Die Oberfläche läuft dann mit Vite auf `http://localhost:3000`, die API auf `http://127.0.0.1:3001`. Der Vite-Proxy leitet `/api` weiter. Der Entwicklungsmodus ist nicht für den täglichen Gebrauch gedacht und legt ebenfalls Daten in `data/` ab.

### Nützliche Befehle

```bat
npm run typecheck
npm test
npm run test:e2e
npm run test:load
```

`npm run test:e2e` benötigt installierte Playwright-Browser. `npm run test:load` prüft große Datenbestände getrennt von den produktiven Daten.

## Datenordner

Standardmäßig liegt alles unter:

```text
data/
├── focusflow.db        SQLite-Datenbank
├── uploads/            PDFs, Bilder und Hintergründe
├── backups/            automatische, manuelle und Sicherheitsbackups
└── focusflow.pid       Prozesskennung des laufenden Servers
```

Der Ordner wird beim ersten Start angelegt. Er ist nicht Teil des Quellcodes und darf nicht in eine Versionsverwaltung aufgenommen werden.

### Anderer Speicherort oder Port

Für Fortgeschrittene lassen sich Umgebungsvariablen setzen:

```bat
set FOCUSFLOW_DATA_DIR=D:\FocusFlow-Daten
set PORT=3000
npm start
```

`FOCUSFLOW_DB_PATH` kann zusätzlich einen abweichenden Pfad für die Datenbankdatei setzen. Ohne Angabe bindet der Server nur an `127.0.0.1`; die App ist damit nicht aus dem lokalen Netzwerk erreichbar.

## Beenden

- `stop.bat` beendet den von FocusFlow gestarteten Server.
- Alternativ das Serverfenster schließen oder `Strg+C` drücken.
- Vor dem Kopieren oder manuellen Sichern der Datenbank den Server beenden.

## Deinstallation ohne Datenverlust

1. `stop.bat` ausführen.
2. Eine aktuelle Sicherung erstellen, siehe [Backup](docs/BACKUP.md).
3. Den Programmordner löschen oder umbenennen.
4. Den Ordner `data/` behalten, wenn du die Daten später weiterverwenden möchtest. Er kann separat gesichert oder in eine neue Installation kopiert werden.
5. Node.js nur deinstallieren, wenn es nicht von anderen Programmen benötigt wird.

Eine Neuinstallation erkennt einen vorhandenen `data/`-Ordner und verwendet die bisherigen Daten weiter. Vor einem Update trotzdem eine Sicherung anlegen.

## Fehlerbehebung

### „node“ oder „npm“ wird nicht erkannt

- Node.js 24 LTS installieren.
- Danach alle Eingabeaufforderungen schließen und neu öffnen; Windows übernimmt den neuen `PATH` nicht in bereits laufende Fenster.
- Installation mit `node --version` prüfen.

### Port 3000 ist belegt

Der Server startet nicht, wenn bereits ein anderes Programm Port 3000 verwendet.

```bat
netstat -ano | findstr :3000
```

Den angezeigten Prozess beenden oder `stop.bat` ausführen, falls es eine alte FocusFlow-Instanz ist. Als Ausweichlösung kann ein anderer Port gesetzt werden:

```bat
set NODE_ENV=production
set PORT=3001
npm start
```

Dann die App unter `http://localhost:3001` öffnen. `start.bat` ist auf Port 3000 abgestimmt; für einen dauerhaft anderen Port muss die Verknüpfung angepasst werden.

### Installation schlägt bei `better-sqlite3` fehl

Meldungen wie `gyp ERR! find VS` oder „You need to install the latest version of Visual Studio“ bedeuten, dass npm die Datenbank-Komponente selbst kompilieren will. Das ist nicht nötig, denn `better-sqlite3` enthält fertige Binärdateien.

`install.bat` übergibt deshalb bereits `--ignore-scripts`. Wer von Hand installiert, nutzt denselben Zusatz:

```bat
rmdir /s /q node_modules
npm ci --ignore-scripts
npm run build
```

Zusätzlich prüft `install.bat` nach der Installation, ob die Datenbank-Komponente lädt. Schlägt diese Prüfung fehl, Node.js 24 LTS neu installieren und `install.bat` erneut ausführen.

### Die Seite lädt, aber Daten fehlen

- Prüfen, ob der Server läuft und `http://localhost:3000/api/health` antwortet.
- Unter **Einstellungen → Datenbank** die Integritätsprüfung ausführen.
- Keine Dateien in `data/` von Hand umbenennen, während der Server läuft.
- Bei Verdacht auf einen Defekt den Server beenden und die letzte Sicherung prüfen.

### Browser zeigt eine alte Version

`start.bat` neu ausführen und die Seite mit `Strg+F5` hart neu laden. Nach einem Update muss `npm run build` erneut ausgeführt werden.

### Zugriff über das Netzwerk funktioniert nicht

Das ist beabsichtigt. Der Server bindet standardmäßig nur an `127.0.0.1`. FocusFlow ist eine Einzelplatzanwendung und nicht für Mehrbenutzer- oder Netzwerkbetrieb ausgelegt.
