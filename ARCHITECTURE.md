# FocusFlow – Architektur

## 1. Überblick
FocusFlow ist eine lokale Desktop-Web-App. Ein einzelner Node-Prozess liefert im Produktionsbetrieb die gebaute React-App und die REST-API aus. SQLite speichert alle Daten. Der Server bindet ausschließlich an `127.0.0.1`.

```
Browser (React + Vite Build)
   │  REST /api  +  statische Dateien
   ▼
Fastify (127.0.0.1:3000, Dev-API 3001)
   ├── Routen (server/routes/*)
   ├── Dienste (Timer, Planer, Statistiken, Gamification, Backups)
   ├── SQLite (better-sqlite3, WAL, Migrationen)
   └── Uploads/Backups (data/)
```

## 2. Verzeichnisstruktur
```
server/            Fastify-App, DB, Routen, Dienste
  db/              Verbindung, Migrationen, Schema
  routes/          REST-Endpunkte je Fachbereich
  services/        Timer, Planer, Statistiken, Gamification, Backup, …
  data/            statische Katalogdaten (Erfolge, Shop, Modulvorlagen)
src/               React-Frontend
  components/ui/   shadcn/ui-basierte Basiskomponenten
  components/layout/ App-Shell, Sidebar, Suche, Mini-Timer
  pages/           Seiten der Navigation
  lib/             API-Client, Formatierung, Themes, Stores
extension/         Manifest-V3-Erweiterung (Chrome/Edge)
shared/            gemeinsame Typen/Konstanten
public/            PWA-Manifest, Service Worker, Icons
tests/             Unit-, Integrations-, E2E- und Lasttests
docs/              Installations-, Bedienungs- und Sicherungsanleitung
data/              Laufzeitdaten (nicht versioniert): DB, Uploads, Backups
```

## 3. Datenbank
- Engine: SQLite, `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`.
- Migrationen: nummerierte SQL-Schritte in `server/db/migrations.ts`, protokolliert in `schema_migrations`. Vor jeder ausstehenden Migration wird automatisch eine Sicherung der DB erstellt.
- Zeitstempel: ISO-8601 in UTC. Tageszuordnungen erfolgen lokal über `Intl`/`Date` (Zeitzone des PCs).
- IDs: UUID v4 (`crypto.randomUUID()`), zusätzlich fachliche Eindeutigkeiten (z. B. XP-Quelle+Regel).
- Zentrale Tabellen: `settings`, `semesters`, `modules`, `topics`, `exams`, `tasks`, `subtasks`, `sessions`, `goals`, `habits`, `habit_completions`, `flashcard_decks`, `flashcards`, `card_reviews`, `note_folders`, `notes`, `pdf_files`, `pdf_annotations`, `calendar_events`, `mock_exams`, `achievements`, `xp_events`, `wallet_transactions`, `inventory`, `room_state`, `sound_mixes`, `distraction_parking`, `timer_templates`, `plan_history`, `uploads`, `backup_log`.

Details siehe `server/db/migrations.ts` (vollständiges Schema).

## 4. Timer-Modell (zuverlässige Zeiterfassung)
Persistierter Zustand in `sessions`:
- `mode`: `pomodoro | countdown | stopwatch | flowtime | deep_work`
- `status`: `running | paused | completed | cancelled`
- `phase`: `focus | short_break | long_break | break`
- `phase_started_at`, `phase_ends_at` (UTC, nullable), `remaining_seconds` (bei Pause)
- `focus_seconds`, `break_seconds`: bis zum letzten Sync verbuchte Zeit
- `rounds_completed`, `pomodoro_config` (JSON: `focusMinutes`, `shortBreakMinutes`, `longBreakMinutes`, `rounds`, `autoStart`)
- `awaiting_phase_switch`: nach manuellem Phasenende
- `last_seen_at`: letzter Heartbeat/Sync (Serverzeit)
- `pending_gap`: JSON mit Zustand am Lückenbeginn, falls Abwesenheit erkannt wurde
- `owner_token`: Besitzer-Tab (nur dieser darf steuern)
- `laps` (JSON), Journalfelder (`concentration`, `success`, `difficulty`, `satisfaction`, `learned`, `repeat_text`, `distraction_text`, `next_step`, `journaled_at`)

Regeln:
1. Jede Zeitberechnung nutzt ausschließlich Serverzeit (`Date.now()`). Client-Uhren werden ignoriert.
2. `focus_seconds` wird nur in Phase `focus` erhöht; Pausen/Unterbrechungen nie.
3. Countdown/Pomodoro enden exakt an `phase_ends_at`; abgelaufene Zeit wird nicht unbegrenzt gezählt.
4. Heartbeat alle 20 s. Liegt der letzte Sync länger als 120 s zurück, friert der Server den Zustand am Lückenbeginn ein (`pending_gap`) und fragt den Nutzer: „Als Lernzeit zählen?“ – Annehmen rechnet die Lücke regelkonform ab, Ablehnen setzt die Phase mit gleicher Restzeit ab jetzt fort.
5. Maximal eine aktive Sitzung (`running`/`paused`). Ein `owner_token` verhindert parallele Steuerung aus mehreren Tabs; andere Tabs sehen read-only und können die Sitzung nach Bestätigung übernehmen.
6. Seitenreload, Browser-Neustart, Server-Neustart, Ruhezustand und Systemzeitänderungen sind durch Persistenz + Lückenlogik abgedeckt.
7. Nach Abschluss werden Journal, XP, Erfolge, Gewohnheiten und Statistik automatisch aus den echten Daten abgeleitet.

## 5. REST-API (Auszug)
Alle Antworten JSON; Fehler `{ "error": "deutsche Meldung" }` mit passendem HTTP-Status.
- `GET /api/health`
- `GET/PUT /api/settings`, `GET /api/search?q=`
- `GET/POST/PATCH/DELETE /api/semesters`, `/api/modules`, `/api/topics`, `/api/exams`
- `GET /api/modules/templates`, `POST /api/modules/import-templates`
- `GET/POST/PATCH/DELETE /api/tasks`, `/api/tasks/:id/subtasks`, `POST /api/tasks/:id/complete`
- `GET /api/timer/current`, `POST /api/timer/start|sync|pause|resume|next-phase|extend|finish|cancel|resolve-gap|claim|lap|note|distraction|switch-task|journal|templates`
- `GET/POST/PATCH/DELETE /api/calendar/events`, `POST /api/calendar/import-ics`, `GET /api/calendar/export.ics`
- `GET /api/planner/overview`, `POST /api/planner/generate|apply|undo`, `GET/POST/PATCH/DELETE /api/planner/config`
- `GET /api/stats/overview|insights|compare|heatmap|report|export`, … (Query: `from`, `to`, `moduleId`, `compareFrom`, `compareTo`)
- `GET/POST/PATCH/DELETE /api/habits`, `POST /api/habits/:id/toggle`, `GET /api/habits/overview`
- `GET/POST/PATCH/DELETE /api/flashcards/decks`, `/api/flashcards/cards`, `POST /api/flashcards/cards/:id/review`, `GET /api/flashcards/overview`, `POST /api/flashcards/import`, `GET /api/flashcards/export`
- `GET/POST/PATCH/DELETE /api/notes`, `/api/notes/folders`, `GET /api/notes/search`
- `POST /api/files/upload?kind=pdf|image|background|avatar`, `GET /api/files/:id`, `PATCH /api/files/:id`
- `GET/POST/PATCH/DELETE /api/pdf/:id/annotations`, `GET /api/pdf/:id/state`, `PUT /api/pdf/:id/state`
- `GET/POST/PATCH/DELETE /api/mock-exams`, `POST /api/mock-exams/:id/finish`, `POST /api/mock-exams/:id/convert`
- `GET /api/gamification/profile`, `/achievements`, `POST /api/gamification/claim`, `GET/PUT /api/gamification/settings`
- `GET /api/room`, `POST /api/room/place|move|remove|buy|equip`, `POST /api/room/save`
- `GET/POST/DELETE /api/sounds/mixes`
- `GET/POST/PATCH/DELETE /api/journal`
- `GET /api/assistant/advice|recommend|what-now|reports|ollama/status`, `POST /api/assistant/ollama`
- `GET /api/backups`, `POST /api/backups`, `POST /api/backups/:name/restore`, `GET /api/backups/export`, `POST /api/backups/import`, `POST /api/db/integrity`
- `GET/POST/DELETE /api/extension/...` (Timer-Bridge für die Erweiterung)

## 6. Designsystem
- CSS-Variablen in `src/index.css`: `--bg`, `--sidebar`, `--card`, `--card-2`, `--hover`, `--border`, `--text`, `--muted`, `--primary`, `--success`, `--warning`, `--danger`.
- Themes: `dark` (Standard), `light`, `amoled`; Akzentfarben und Farbschemata über `data-accent`/CSS-Variablen; Skalierung über `--font-scale`; `data-reduced-motion` deaktiviert Übergänge/Animationen.
- Schriften: lokaler System-Stack (keine externen Font-Requests).
- Wiederverwendbare Komponenten in `src/components/ui`: `Button`, `Card`, `Input`, `Textarea`, `Select`, `Badge`, `Dialog`, `Switch`, `Tabs`, `Progress`, `EmptyState`, `PageHeader`, `Segmented`, `Slider`, `Checkbox`, `Dropdown`, `Tooltip`, `ConfirmDialog`.
- Diagramme: Recharts mit CSS-Variablen, Tooltips, Legenden, responsiven Containern.
- Layout: einklappbare Sidebar (248 px / 72 px), Topbar 60 px, Inhalt mit max. Breite 1800 px, responsive Grid.

## 7. Sicherheit & Datenschutz
- Server bindet nur an `127.0.0.1`; CORS nur für eigene Dev-/Produktions-Ursprünge und Browser-Erweiterungen.
- Keine externen Requests durch die App; CSP-freundliche lokale Assets; Service Worker cached nur eigene Dateien.
- Datei-Uploads: Größenlimit, Typprüfung, zufällige Dateinamen, kein Ausführen von Uploads.
- Erweiterungs-Endpunkte benötigen ein in den Einstellungen erzeugtes Token.
- Backups: täglich automatisch, manuell, vor Migrationen; ZIP-fähige Sicherung (DB + Uploads) über eigenes Archivformat bzw. `tar`-unabhängige JSON-/Binärsicherung. Wiederherstellung erstellt vorher ein Sicherheitsbackup.
