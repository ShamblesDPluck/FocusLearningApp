# FocusFlow – Testbericht

**Stand:** 2026-12-21  
**Version:** 0.1.0  
**Umgebung:** Cloud-Linux-VM, Node.js 24.22.1, npm 11.19.1, Chromium über den Preview-Browser

Dieser Bericht nennt nur Ergebnisse, die in dieser Umgebung tatsächlich ausgeführt wurden. Nicht ausführbare Prüfungen sind ausdrücklich als offen markiert.

## Ergebnisübersicht

| Prüfung | Werkzeug | Umfang | Ergebnis |
|---|---|---|---|
| Frontend-Typecheck | `tsc --noEmit -p tsconfig.json` | gesamtes React-Projekt | **bestanden**, Exit 0 |
| Server-Typecheck | `tsc --noEmit -p tsconfig.server.json` | Fastify, Services, Datenbank | **bestanden**, Exit 0 |
| Unit-/Integrationstests | Vitest | 11 Dateien, 76 Tests | **76/76 bestanden** |
| Produktionsbuild | Vite 8 + tsup | Frontend und Server | **bestanden**, Exit 0 |
| Volumen-/Lasttest | `npm run test:load` | 10.000 Sitzungen, 1.000 Aufgaben, 5.000 Karten, 50 Module, 20 Prüfungen | **bestanden**, Exit 0 |
| Produktions-Smoke-Test | gebauter Server, frische DB | Start, HTML-Routen, API, Manifest, Service Worker, Icons | **bestanden** |
| Browser-QA | Playwright-Preview | 12 Hauptseiten auf Desktop und Mobil, Interaktionen | **bestanden**, siehe Details |
| Backup-Werkzeug | `scripts/backup.ts` | QA-Datenbank, Uploads, Integritätsprüfung | **bestanden**, Exit 0 |
| Playwright-E2E-Suite | `@playwright/test` | 26 konfigurierte Tests | **nicht ausgeführt** (fehlende Systembibliotheken) |
| Windows-Batchdateien | statische Prüfung | `install.bat`, `start.bat`, `stop.bat`, `backup.bat` | **nicht auf Windows ausgeführt** |

## Unit- und Integrationstests

Ausgeführt mit `npx vitest run`:

```text
Test Files  11 passed (11)
Tests       76 passed (76)
Duration    4.27s
Exit        0
```

Abgedeckt sind unter anderem Levelsystem und Erfolge, Lernzimmer, Statistik, Module und Semester, Aufgaben, Karteikarten/FSRS, Erweiterungs-API, Notizen/Dateien, Planer, ICS, Prüfungen und Lernassistent.

## Produktionsbuild

Ausgeführt mit `npm run build`:

- Vite: 3.766 Module transformiert, Build erfolgreich.
- Hauptbundle: ca. 3,55 MB (gzip ca. 1,03 MB), CSS ca. 171 KB.
- Serverbundle: `dist-server/index.js`, ca. 482 KB.
- Warnung: Das Hauptbundle liegt über der eingestellten Warnschwelle von 2.500 KB. Das ist eine Optimierungsnotiz, kein Buildfehler.

## Produktions-Smoke-Test

Der gebaute Server wurde mit einer frischen temporären Datenbank unter `/tmp/focusflow-prod-smoke` auf Port 3100 gestartet.

| Prüfung | Ergebnis |
|---|---|
| Start und Migrationen | erfolgreich, SQLite-Datenbank angelegt |
| `/` und `/fokus` mit `Accept: text/html` | HTTP 200, SPA-HTML |
| `/manifest.webmanifest` | HTTP 200, gültiges JSON |
| `/sw.js` | HTTP 200 |
| `/icons/icon-192.png`, `/icons/icon-512.png` | HTTP 200, korrekte PNG-Größen |
| `/api/health` | HTTP 200 |
| `/api/settings` | HTTP 200, Standardwerte |
| Service-Worker-Registrierung im Build | vorhanden |

## Volumen-/Lasttest

Ausgeführt mit `npm run test:load` gegen eine isolierte temporäre SQLite-Datenbank:

```text
Seed: 172 ms · Gesamt: 531 ms
Bestand: 50 Module, 20 Prüfungen, 1000 Aufgaben, 5000 Karten, 10000 Sitzungen

Health                      0.7 ms  HTTP 200
Statistik-Übersicht        82.8 ms  HTTP 200  10000 Sitzungen, 499960 Min.
Aufgabenliste              11.7 ms  HTTP 200  1000 Aufgaben
Karteikarten-Übersicht     29.2 ms  HTTP 200  5000 Karten in 50 Stapeln
Lernplaner-Übersicht        9.9 ms  HTTP 200  20 Prüfungen
Dashboard/Automatik        61.1 ms  HTTP 200  499960 Lernminuten gesamt
Exit                        0
```

Die produktive Datenbank `data/` und die QA-Datenbank `/tmp/focusflow-qa` wurden dabei nicht verändert. Die temporäre Lasttest-Datenbank wurde nach Erfolg gelöscht.

## Browser-QA

Die Prüfung lief über den Playwright-Preview-Browser gegen den laufenden Entwicklungsserver mit echten QA-Daten.

### Seiten und Viewports

Geprüft wurden `/`, `/fokus`, `/aufgaben`, `/lernplaner`, `/kalender`, `/statistiken`, `/karteikarten`, `/notizen`, `/gewohnheiten`, `/erfolge`, `/lernzimmer` und `/einstellungen`.

- **Desktop 1440 × 900:** alle Seiten laden, jeweils eine sichtbare Hauptüberschrift, keine React- oder PageErrors, kein horizontaler Seiten-Overflow.
- **Mobil 390 × 844:** alle Seiten laden ohne horizontalen Seiten-Overflow, nachdem vier Layoutfehler behoben wurden (Aufgaben, Statistiken, Gewohnheiten, Erfolge).
- **Screenshots:** `screenshots/dashboard.png`, `screenshots/qa-*.png`.
- **Bekannte Konsolenmeldung:** Der Preview-Host liefert für `/manifest.webmanifest` HTTP 403. Der lokale Vite-Server und der Produktionsserver liefern dieselbe Datei mit HTTP 200; die Meldung ist eine Einschränkung des Preview-Proxys, kein App-Fehler.

### Interaktionen

- Fokus-Timer über „Fokus starten“ gestartet; Countdown lief, „Pausieren“ stoppte die Anzeige, „Fortsetzen“ war verfügbar.
- Beenden-Dialog geöffnet; Optionen „Weiter lernen“, „Verwerfen“ und „Sitzung abschließen“ vorhanden. „Verwerfen“ beendet die Sitzung; danach meldet `/api/timer/current` wieder `session: null`.
- Aufgaben-Dialog „Neue Aufgabe“ geöffnet: Pflichtfeld, Beschreibung, Fach, Unterthema, Priorität, Fälligkeit, Aufwand, Status, Wiederholung und Notizen vorhanden; Escape schließt den Dialog.
- Navigation, Tabs, Filter, Diagramme und responsives Sidebar-Verhalten wurden auf den geprüften Seiten dargestellt.

### Gefundene und behobene Fehler

| Fehler | Ursache | Behebung |
|---|---|---|
| Lernplaner zeigte „0,2 h“ statt „12,3 h“ | `formatHours` erwartete Minuten, der Planer übergibt Stunden | neue Funktion `formatDecimalHours`; Planer und Vorschau umgestellt |
| Wochenziel zeigte bei 44 % das Wort „erreicht“ | festes Label im Fortschrittsring | neutrales Label „Fortschritt“; „Ziel erreicht“ nur bei tatsächlicher Zielerreichung |
| Lernassistent zeigte „Min..“ | Satzpunkt zusätzlich zum Punkt der Minutenformatierung | Satzzeichen korrigiert |
| Erfolge-Toast erschien doppelt | paralleler Doppelaufruf im Entwicklungsmodus | einmalige Anzeige pro Erfolgs-ID-Satz |
| Mobile Überläufe auf vier Seiten | nicht umbrechende Segment-Schalter und ein Grid-Element ohne `min-w-0` | umbruchfähige Schalter, `min-w-0`, `overflow-x-clip` am Hauptbereich |
| PWA-Icons und Service Worker fehlten | Dateien waren nicht angelegt | PNG-Icons, `public/sw.js` und Produktionsregistrierung ergänzt |

## E2E-Suite

Die Playwright-Konfiguration und 26 Tests sind vorhanden (`playwright.config.ts`, `tests/e2e/smoke.spec.ts`) und wurden per `npx playwright test --list` erfolgreich erkannt. Ein echter Lauf war in dieser VM nicht möglich: Chromium ist installiert, aber die benötigten Systembibliotheken (`libglib-2.0.so.0`, `libnss3.so` u. a.) fehlen, und ohne Root-Rechte konnten sie nicht installiert werden. Die Suite darf deshalb **nicht** als bestanden gewertet werden.

Die oben beschriebene Browser-QA wurde stattdessen mit dem funktionierenden Preview-Browser ausgeführt und durch Screenshots belegt.

## Backup-Test

`scripts/backup.ts` wurde mit `FOCUSFLOW_DATA_DIR=/tmp/focusflow-qa` ausgeführt:

- Online-Sicherung erfolgreich erstellt.
- 83 Sitzungen, 12 Aufgaben, 12 Karten und Uploads enthalten.
- SQLite-Integritätsprüfung: `ok`.
- Manifest mit Zählerständen geschrieben.

## Nicht geprüft

- Ausführung der Windows-Batchdateien auf einem echten Windows-PC. Sie wurden nur statisch auf Pfade, Fehlerbehandlung und Syntax geprüft.
- Automatisierte E2E-Suite (siehe oben).
- Visuelle Prüfung auf einem echten Windows-Browser mit anderer Display-Skalierung.
- Langzeitverhalten über mehrere Tage, echter Ruhezustand und Systemzeitumstellung. Die Timer-Lückenlogik ist durch Unit-Tests und Architektur abgedeckt, aber nicht in einem echten Windows-Ruhezustand getestet.

## Datentrennung

- QA-Daten: `/tmp/focusflow-qa`
- Produktions-Smoke-Test: `/tmp/focusflow-prod-smoke`
- Lasttest: temporäre Datenbank unter `/tmp/focusflow-load-*`, nach Erfolg gelöscht
- Produktive Daten: `data/` (nicht im Repository, nicht für Tests verwendet)

Es wurden keine erfundenen Statistiken oder Mock-Daten in die Produktion geschrieben.
