# FocusFlow – Funktionsübersicht

Diese Übersicht beschreibt den implementierten Funktionsumfang. Sie ist keine Marketingliste: Nicht enthaltene Punkte sind am Ende ausdrücklich genannt.

## Feature-Matrix

| Bereich | Implementierte Funktionen | Status |
|---|---|---|
| **Lokaler Betrieb** | Fastify-Server nur auf `127.0.0.1`, React-Oberfläche, SQLite-Datenbank, keine Registrierung, keine Cloud, keine Telemetrie | Vorhanden |
| **Dashboard** | Lernzeit, Ziele, Streak, Level, Aufgaben, letzte Sitzungen, Lernassistent, Empfehlungen, anpassbare Widgets | Vorhanden |
| **Fokus-Timer** | Pomodoro, Countdown, Stoppuhr, Flowtime, Deep Work; Start, Pause, Fortsetzen, Verlängern, Phase wechseln, Abschluss, Abbruch | Vorhanden |
| **Timer-Zuverlässigkeit** | Serverseitige Zeit, persistierter Zustand, Heartbeat, Lückenerkennung mit Nutzerentscheidung, Owner-Token für parallele Tabs, Übernahme durch anderen Tab | Vorhanden |
| **Timer-Extras** | Runden, automatischer Phasenwechsel, Pausen, Journal, Verlängerung, Zwischenzeiten, Aufgabenwechsel, Vorlagen | Vorhanden |
| **Fokusumgebung** | Lokale Ambient-Sounds, Mixer, gespeicherte Mixes, visuelle Umgebungen, eigene Hintergrundbilder, reduzierte Animationen | Vorhanden |
| **Ablenkungsschutz** | Abschweifungsablage, Schnellnotiz, Fokusregeln, optionaler Browser-Schutz | Vorhanden |
| **Aufgaben** | Liste, Kanban, Kalender, Eisenhower-Matrix, Prioritäten, Fälligkeit, Schätzaufwand, Tags, Unteraufgaben, Wiederholung, Suche und Filter | Vorhanden |
| **Semester und Module** | Semester, Module, Farben, ECTS, Dozent, Zeitraum, Themen, Lernziele, Archivierung, Vorlagenimport | Vorhanden |
| **Prüfungen** | Prüfungsarten, Datum, Raum, Schwierigkeit, Priorität, Wissensstand, Aufwand, Themenfortschritt, Countdown, Risikobewertung | Vorhanden |
| **Probeklausuren** | Erfassen, bewerten, Ergebnis dokumentieren und in eine Prüfung überführen | Vorhanden |
| **Lernplaner** | Prüfungsübersicht, Kapazitätsberechnung, automatische Blockplanung, Wiederholungen, Puffer, Vorschau, Übernehmen, Rückgängig machen | Vorhanden |
| **Kalender** | Tag, Woche, Monat, Semester, Termine, Kategorien, Fächer, Drag-and-drop, Tagesansicht, geplante vs. tatsächliche Zeit | Vorhanden |
| **Kalender-Austausch** | ICS-Import und ICS-Export; kein automatischer Zwei-Wege-Sync | Vorhanden, begrenzt |
| **Statistiken** | Kennzahlen, Lernzeitverlauf, Wochenvergleich, Heatmap, Fächer- und Themenauswertung, Ziele, Erkenntnisse, Rekorde | Vorhanden |
| **Berichte und Export** | CSV, JSON, PDF, Zeitraum- und Filterauswahl, Journalberichte | Vorhanden |
| **Journal** | Sitzungsreflexion, Stimmung, Konzentration, Gelerntes, Wiederholung, nächster Schritt | Vorhanden |
| **Karteikarten** | Stapel, Unterstapel, Karten, Markdown, Formeln, Code, Lückentext, Suche, Aktivieren/Aussetzen | Vorhanden |
| **Spaced Repetition** | FSRS-Planung, Fälligkeiten, Bewertung, Wiederholungsprognose, Kartenstatistik | Vorhanden |
| **Karten-Austausch** | CSV-Import und CSV-Export | Vorhanden |
| **Notizen** | Markdown-Editor, Vorschau, Ordner, Favoriten, Fächer, Tags, Suche | Vorhanden |
| **PDF** | Lokaler PDF-Reader, Seitenansicht, Anmerkungen, gespeicherter Zustand | Vorhanden |
| **Lernarbeitsplatz** | Split-Screen aus Notiz und PDF | Vorhanden |
| **Gewohnheiten** | Tägliche und wöchentliche Gewohnheiten, manuelle und automatische Erfüllung, Serien, Rekorde, Monatsansicht | Vorhanden |
| **Urlaubsmodus** | Zeitraum festlegen, Serien während der Pause schonen | Vorhanden |
| **Ziele** | Tages-, Wochen- und Monatsziel, aktive Tage, Fortschrittsanzeige | Vorhanden |
| **Gamification** | XP, Level, Fokusmünzen, 120 Level, über 100 Erfolge, Titel, Profil, Rekorde, XP-Verlauf | Vorhanden |
| **Lernzimmer** | Shop, Inventar, Platzieren, Verschieben, Entfernen, Speichern, Tagesansicht | Vorhanden |
| **Profil** | Name, Titel, Profilbild, Statistiken, seltenste Erfolge | Vorhanden |
| **Darstellung** | Dark, Light, AMOLED, Akzentfarben, Schriftgröße, Hintergrundbild, reduzierte Animationen | Vorhanden |
| **Barrierefreiheit** | Tastaturbedienung, sichtbare Fokuszringe, ARIA-Beschriftungen, reduzierte Bewegung, responsive Layouts | Vorhanden |
| **Suche** | Globale Befehlspalette für Seiten und Inhalte, Schnellaktionen | Vorhanden |
| **Einstellungen** | Allgemein, Darstellung, Profil, Timer, Pomodoro, Ziele, Planung, Benachrichtigungen, Sounds, Tastenkürzel, Fokusregeln, Gamification, Datenschutz, Datenbank, Backups, Import/Export | Vorhanden |
| **Backups** | Automatisch täglich, manuell, vor Migrationen und Wiederherstellungen, ZIP-Export/Import, Wiederherstellung, Aufbewahrungslimit | Vorhanden |
| **Datenintegrität** | SQLite-Integritätsprüfung, Fremdschlüsselprüfung, Größen- und Bestandsanzeige | Vorhanden |
| **Windows-Start** | `install.bat`, `start.bat`, `stop.bat`, `backup.bat`, optionale Desktop-Verknüpfung | Vorhanden |
| **Browser-Erweiterung** | Manifest V3 für Chrome/Edge, Fokus-Sperren, Profile, Erlaubnislisten, zeitlich begrenzte Sperren, Statistik | Optional vorhanden |
| **PWA** | Web-App-Manifest, PNG-Icons und App-Shell-Cache; Installation im Browser möglich, Daten benötigen weiterhin den lokalen Server | Optional vorhanden |
| **Lokale KI** | Optionales Ollama-Modell für Assistentenantworten, standardmäßig aus | Optional vorhanden |

## Bewusste Abgrenzung

Folgende Funktionen sind **nicht** enthalten:

- Benutzerkonten, Anmeldung, Rollen oder Mehrbenutzerbetrieb
- Cloud-Synchronisierung zwischen Geräten
- Telemetrie, Werbung, Produktanalyse oder externe Konten
- automatischer Zwei-Wege-Sync mit Google, Outlook oder Apple Kalender
- native Apps für Android oder iOS
- Blockieren von Desktop-Programmen oder Spielen
- garantierte Datenrettung nach Löschung oder Defekt
- KI-Clouddienste; Ollama ist ausschließlich lokal und optional
- automatische Prüfungsanmeldung oder Notenübertragung ins Hochschulsystem

## Testbare Kernzusagen

- Pausen und Unterbrechungen erhöhen die Lernzeit nicht.
- Ein abgeschlossener Timer wird nicht doppelt als Sitzung verbucht.
- XP und Erfolge werden aus echten Aktionen abgeleitet.
- Der Planer überschreitet keine eingestellten Tageslimits und zeigt fehlende Zeit an.
- Backups enthalten Datenbank und Uploads; vor einer Wiederherstellung wird ein Sicherheitsbackup erstellt.
- Ohne laufenden lokalen Server stehen keine aktuellen Daten zur Verfügung.

Der tatsächliche Prüfstand ist in [TEST_REPORT.md](../TEST_REPORT.md) dokumentiert.
