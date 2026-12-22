# FocusFlow

FocusFlow ist eine lokale Studien- und Produktivitäts-App für Windows. Sie verbindet einen zuverlässigen Fokus-Timer mit Lernplanung, Aufgaben, Kalender, Karteikarten, Notizen, Statistiken und einem spielerischen Lernzimmer.

Alle Daten bleiben auf deinem PC. Es gibt **kein Login, keine Cloud, keine Telemetrie und keine externen Dienste im Standardbetrieb**. Der lokale Server ist nur über Loopback erreichbar; die Oberfläche läuft im Browser unter `http://localhost:3000`.

![FocusFlow Dashboard](screenshots/dashboard.png)

## Funktionen

- **Fokus-Timer:** Pomodoro, Countdown, Stoppuhr, Flowtime und Deep Work; Pausen zählen nie als Lernzeit. Gespeicherter Serverzustand übersteht Tabwechsel, Reload, Serverneustart und Ruhezustand.
- **Lernplaner:** Prüfungen, Themen, verfügbare Zeiten und Puffer; automatische Lernplanerstellung mit ehrlicher Anzeige nicht platzierbarer Zeit.
- **Kalender:** Tag, Woche, Monat und Semester, Drag-and-drop, geplante und tatsächliche Lernzeit, ICS-Import und -Export.
- **Aufgaben:** Liste, Kanban, Kalender und Eisenhower-Matrix, Unteraufgaben, Prioritäten, Fälligkeiten und Wiederholungen.
- **Studienmodule und Prüfungen:** Semester, Module, Themen, Vorlagen, Prüfungsfortschritt, Risikoeinschätzung und Probeklausuren.
- **Statistiken:** Lernzeitverlauf, Vergleichszeiträume, Heatmap, Fächer- und Themenauswertung, Erkenntnisse, Journal sowie CSV-, JSON- und PDF-Export.
- **Karteikarten:** FSRS-Wiederholungen, Stapel und Unterordner, CSV-Import/-Export, Formeln und Code-Darstellung.
- **Notizen und PDF:** Markdown-Notizen, Ordner, Favoriten, lokaler PDF-Reader mit Anmerkungen und geteilter Lernarbeitsplatz.
- **Gewohnheiten und Ziele:** tägliche und wöchentliche Routinen, Serien, automatische Erfüllung aus Lernaktivitäten und Urlaubsmodus.
- **Gamification:** über 100 Erfolge, 120 Level, XP, Fokusmünzen, Titel und ein umfangreich dekorierbares Lernzimmer. Die Gamification lässt sich deaktivieren.
- **Darstellung:** Standard-Dark-Mode, Light- und AMOLED-Theme, Akzentfarben, Schriftgröße, reduzierte Animationen, Hintergrundbild und anpassbare Dashboard-Widgets.
- **Lokal und sicher:** SQLite-Datenbank, WAL-Modus, automatische Backups, Integritätsprüfung und vollständige ZIP-Sicherung inklusive Uploads.

## Schnellstart unter Windows

1. Projektordner öffnen.
2. `install.bat` ausführen. Das Skript prüft Node.js und npm, installiert die Abhängigkeiten und baut die App.
3. `start.bat` ausführen. Der Browser öffnet `http://localhost:3000`.
4. Beenden mit `stop.bat` oder durch Schließen des Serverfensters.

Voraussetzung ist **Node.js 24 LTS** mit npm. Weitere Schritte und die manuelle Installation stehen in [INSTALLATION.md](INSTALLATION.md).

### Manuell starten

```bat
npm ci --ignore-scripts
npm run build
set NODE_ENV=production
npm start
```

`start.bat` setzt `NODE_ENV=production` automatisch; die App ist dann unter `http://localhost:3000` erreichbar. Für die Entwicklung gibt es `npm run dev` mit Vite unter Port 3000 und der API unter Port 3001.

## Technik

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Radix-basierte UI-Komponenten, Lucide, Recharts, Zustand und dnd-kit.
- **Backend:** Fastify 5, `better-sqlite3`, eigene versionierte SQL-Migrationen, WAL und lokale Dateispeicherung.
- **Tests:** Vitest für Unit- und Integrationstests, Playwright für Browsertests und ein Lasttestszenario für große Datenbestände.
- **Optional:** PWA-Grundlage für die Installation im Browser und eine Manifest-V3-Erweiterung für Fokus-Schutz in Chrome und Edge.

## Daten und Datenschutz

- Datenbank: `data/focusflow.db`
- Uploads: `data/uploads/`
- Backups: `data/backups/`
- Serverbindung: ausschließlich `127.0.0.1`
- Keine Registrierung, keine Cloud-Synchronisierung, keine Analyse- oder Werbedienste.
- Das optionale lokale Ollama-Modell ist standardmäßig aus und wird nur auf ausdrückliche Nutzung angesprochen.

## Dokumentation

- [Installation und Inbetriebnahme](INSTALLATION.md)
- [Bedienungsanleitung](docs/BEDIENUNGSANLEITUNG.md)
- [Funktionsübersicht](docs/FUNKTIONSUEBERSICHT.md)
- [Einschränkungen](docs/EINSCHRAENKUNGEN.md)
- [Backup und Wiederherstellung](docs/BACKUP.md)
- [Browser-Erweiterung](docs/ERWEITERUNG.md)
- [Architektur](ARCHITECTURE.md)
- [Testbericht](TEST_REPORT.md)
- [Changelog](CHANGELOG.md)

## Status

FocusFlow ist eine lokale Anwendung für einen einzelnen Arbeitsplatz. Sie ersetzt keine Prüfungsvorbereitung und gibt keine Erfolgsgarantie. Prüfe vor wichtigen Datenänderungen immer, ob eine aktuelle Sicherung existiert.
