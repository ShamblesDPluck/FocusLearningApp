# FocusFlow – Changelog

Alle wichtigen Änderungen werden hier festgehalten.

## [0.1.1] – 2026-12-22

### Behoben

- `install.bat` bricht unter Windows nicht mehr mit „You need to install the latest version of Visual Studio“ ab. Die Installation nutzt `npm ci --ignore-scripts`, weil `better-sqlite3` bereits fertige Windows-Binärdateien enthält.
- `install.bat` prüft nach der Installation, ob die Datenbank-Komponente lädt, und zeigt sonst eine klare Meldung.
- Installation und Fehlerbehebung sind in `INSTALLATION.md` entsprechend beschrieben.

## [0.1.0] – 2026-12-21

Erste vollständige lokale Version.

### Hinzugefügt

- Lokale React-/Fastify-/SQLite-Anwendung mit Start ausschließlich über Loopback und ohne Login, Cloud oder Telemetrie.
- Fokus-Timer mit Pomodoro, Countdown, Stoppuhr, Flowtime und Deep Work; serverseitige Zeit, Heartbeat, Lückenentscheidung und Schutz vor parallelen Tabs.
- Dashboard, Lernplaner, Kalender, Aufgaben, Studienmodule, Prüfungen und Probeklausuren.
- Statistiken, Journal, Gewohnheiten, Ziele, Heatmaps und CSV-/JSON-/PDF-Export.
- Karteikarten mit FSRS, Notizen, PDF-Reader, Anmerkungen und Lernarbeitsplatz.
- Gamification mit 120 Leveln, 114 Erfolgen, XP, Fokusmünzen, Profil und Lernzimmer.
- Einstellungen für Themes, Akzentfarben, Schriftgröße, reduzierte Bewegung, Hintergründe, Timer und Datenschutz.
- SQLite-Migrationen, WAL-Modus, automatische Backups, Integritätsprüfung und Import/Export.
- Windows-Skripte `install.bat`, `start.bat`, `stop.bat` und `backup.bat` inklusive optionaler Desktop-Verknüpfung.
- PWA-Grundlage mit Manifest, PNG-Icons, Service Worker und App-Shell-Cache.
- Optionale Manifest-V3-Browser-Erweiterung für Chrome und Edge.
- Dokumentation, Unit-/Integrationstests, Browser-QA und Volumentest.
