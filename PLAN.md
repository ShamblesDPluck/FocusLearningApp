# FocusFlow – Implementierungsplan

## Ziel
Persönliches, vollständig lokales Studien- und Produktivitäts-Dashboard für Windows.
Keine Anmeldung, keine Cloud, keine Telemetrie, keine kostenpflichtigen Dienste.

## Ausgangslage (Analyse)
- Repository enthält nur `README.md`.
- Node.js 24.22.1, npm 11.19.1, Git-Branch `freebuff/08ebd10bcfd80da88cad838a`.
- Keine Abhängigkeiten installiert, keine Datenbank vorhanden.

## Technische Leitentscheidungen
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui-basierte Komponenten (Radix), Lucide, Recharts, Motion, Zustand, dnd-kit.
- **Backend:** Node.js, TypeScript, Fastify, REST-API unter `/api`, gebunden an `127.0.0.1`.
- **Datenbank:** SQLite über `better-sqlite3`, versionierte SQL-Migrationen, WAL-Modus, Fremdschlüssel, Integritätsprüfung.
- **Tests:** Vitest, React Testing Library, Playwright, Lasttest mit 10.000 Sitzungen.
- **Start:** `install.bat`, `start.bat`, `stop.bat`, `backup.bat`; Produktionsserver auf `http://localhost:3000`.

## Phasen
| Version | Inhalt | Status |
|---|---|---|
| 0.1 | Fundament: Struktur, DB, Backend, Frontend, Navigation, Designsystem, Startskripte | geplant |
| 0.2 | Timer, Mini-Timer, Module, Lernzeiterfassung, Dashboard | geplant |
| 0.3 | Aufgaben, Kalender, Prüfungsplaner, Lernplanung | geplant |
| 0.4 | Statistiken, Diagramme, Heatmaps, Ziele, Gewohnheiten, Journal | geplant |
| 0.5 | Karteikarten, Notizen, PDF-Reader, Split-Screen, Probeklausur | geplant |
| 0.6 | XP, Level, 80+ Erfolge, Lernzimmer, Shop | geplant |
| 0.7 | Sounds, Umgebungen, Browser-Erweiterung, Ablenkungsschutz | geplant |
| 0.8 | Lernassistent, Empfehlungen, Berichte | geplant |
| 0.9 | Tests, Fehlerbehebung, Performance, Barrierefreiheit, Review | geplant |
| 1.0 | Produktionsbuild, Dokumentation, Abschlussprüfung | geplant |

## Multi-Agent-Strategie
1. **Lead:** Fundament, Datenbankschema, API-Verträge, Designsystem, App-Shell, Timer-Backend, Integration, Dokumentation.
2. **Fachagenten (parallel, getrennte Dateien):**
   - Timer-UI & Mini-Timer
   - Aufgaben & Kanban/Eisenhower
   - Prüfungsplaner, Kalender & Probeklausur
   - Statistiken, Gewohnheiten & Journal
   - Karteikarten & Notizen/PDF-Arbeitsplatz
   - Gamification, Erfolge & Lernzimmer
   - Einstellungen, Sounds, Erweiterung & Modulverwaltung
3. **Prüfagenten:** unabhängiger Code-Review, QA/Playwright, Lasttest und Nachbesserung.

Jeder Agent besitzt klar abgegrenzte Dateien. Gemeinsame Dateien (Konfiguration, Schema, App-Shell) werden nur vom Lead geändert.

## Qualitätsprinzipien
- Alle sichtbaren Werte stammen aus SQLite oder aus realen Uhrzeiten; keine Demo-Daten in der produktiven Datenbank.
- Keine funktionslosen Schaltflächen; jede Aktion schreibt oder liest echte Daten.
- Timer rechnet ausschließlich mit persistierten Zeitstempeln; Pausen zählen nie als Lernzeit.
- Formatierte Fehlermeldungen auf Deutsch, keine unbehandelten Fehler.
- Backups vor jeder Migration und täglich automatisch; Uploads werden mitgesichert.

## Risiken & Gegenmaßnahmen
- **Timer-Konsistenz über Tabs/Neustarts:** serverseitiger Zustand, Heartbeat, Besitzer-Token, Lücken-Erkennung mit Nutzerentscheidung.
- **Zeitumfang:** vertical slices pro Agent, gemeinsame UI-Bausteine, iterative Integration.
- **Native SQLite-Abhängigkeit:** `better-sqlite3` mit Prebuilds; Fallback-Dokumentation für Windows-Build-Tools.
- **Browser-Erweiterung ohne Debugger-API:** Manifest V3 + `declarativeNetRequest` mit Weiterleitung auf lokale Blockierseite.
- **Lokale Assets:** Sounds werden per Web Audio API synthetisiert, Lernzimmer per SVG gerendert, Schriften aus Systembestand.
