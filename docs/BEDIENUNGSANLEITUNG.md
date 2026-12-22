# FocusFlow – Bedienungsanleitung

## 1. Erste Schritte

FocusFlow läuft lokal im Browser und benötigt kein Konto. Nach dem Start über `start.bat` öffnest du `http://localhost:3000`. Beim ersten Start ist die Datenbank leer; lege zuerst Semester, Module und Ziele an oder nutze unter **Studienmodule** die mitgelieferten Vorlagen.

Die Navigation ist in Gruppen gegliedert:

- **Übersicht:** Dashboard
- **Lernen:** Fokus, Lernplaner, Kalender, Aufgaben, Studienmodule, Prüfungen
- **Analyse:** Statistiken
- **Werkzeuge:** Karteikarten, Notizen
- **Motivation:** Gewohnheiten, Erfolge, Lernzimmer
- **System:** Einstellungen

Die Sidebar lässt sich über die Schaltfläche am unteren Rand einklappen. Auf schmalen Fenstern öffnet die Menüschaltfläche oben links die Navigation. Oben rechts findest du jederzeit die globale Suche, die Tastenkürzel und den laufenden Timer.

## 2. Dashboard

Das Dashboard zeigt deinen aktuellen Stand aus echten Daten:

- Lernzeit heute, gestern, diese Woche und im Monat
- Tages-, Wochen- und Monatsziel
- aktuelle Lernserie und aktive Tage
- Level, XP und Fokusmünzen
- offene und überfällige Aufgaben
- letzte Lernsitzungen
- Lernassistent mit konkreten Hinweisen
- schnelle Empfehlung, was du als Nächstes lernen kannst

Über **Anpassen** lassen sich Widgets verschieben, ein- und ausblenden sowie die Anordnung speichern. Die Anordnung wird lokal in den Einstellungen gespeichert. Der Lernassistent berechnet seine Hinweise aus deinen Daten und erfindet keine Statistiken. Ein Klick auf einen Hinweis öffnet den passenden Bereich.

## 3. Fokus und Timer

### Modi

- **Pomodoro:** Fokusphasen mit kurzen und langen Pausen. Runden, Fokusdauer und Pausen sind in den Einstellungen konfigurierbar.
- **Countdown:** eine feste Lernzeit ohne automatische Pausen.
- **Stoppuhr:** offene Lernzeit ohne festes Ende.
- **Flowtime:** Lernzeit ohne festen Takt; Pausen werden bewusst eingeplant.
- **Deep Work:** strenge Fokusansicht mit optional ausgeblendeter Sidebar und reduzierten Animationen.

### Eine Sitzung starten

1. **Fokus** öffnen.
2. Modus wählen.
3. Optional Studienfach, Unterthema und Aufgabe zuordnen.
4. **Fokus starten** anklicken.

Während der Sitzung kannst du pausieren, fortsetzen, die Phase beenden, die Zeit verlängern oder die Sitzung abbrechen. Pausen und Unterbrechungen werden nicht als Lernzeit gezählt. Der Timer rechnet auf dem Server; die Uhr deines Browsers ist nicht maßgeblich.

### Zuverlässigkeit

Der Zustand wird in der lokalen Datenbank gespeichert. Ein Tabwechsel, ein Neuladen der Seite, ein Browserneustart, ein Serverneustart oder der Ruhezustand des PCs beenden die Sitzung nicht automatisch. Nach einer längeren Abwesenheit fragt FocusFlow, ob die Lücke als Lernzeit gewertet werden soll. Diese Entscheidung wird protokolliert.

Mehrere Tabs können dieselbe Sitzung sehen. Nur der besitzende Tab darf sie steuern; ein anderer Tab kann die Steuerung nach einer Bestätigung übernehmen. So entstehen keine doppelten oder widersprüchlichen Timerzustände.

### Abschluss und Journal

Nach dem Abschluss kannst du Konzentration, Erfolg, Schwierigkeit und Zufriedenheit bewerten sowie gelernten Stoff, Wiederholungsbedarf und den nächsten Schritt notieren. Die Angaben fließen in Statistik, Journal und Lernassistent ein. Abgeschlossene Sitzungen vergeben – sofern Gamification aktiv ist – XP und Fokusmünzen.

### Ambient-Sounds und Fokusumgebung

Der Sound-Mixer erzeugt Geräusche lokal im Browser, zum Beispiel Regen, Gewitter, Feuer, Wald, Bibliothek, Café, Tastatur, White Noise oder Brown Noise. Mehrere Klänge lassen sich mischen und als Mix speichern. Die Fokusumgebung ändert die visuelle Bühne; eigene Hintergrundbilder können in den Einstellungen hinterlegt werden.

### Abschweifungen und Schnellnotiz

Gedanken, die dich während des Lernens unterbrechen, kannst du in der **Abschweifungsablage** parken. Sie stören die Sitzung nicht und können später erledigt oder gelöscht werden. Die Schnellnotiz legt ohne Verlassen der Fokusansicht eine Notiz an.

### Mini-Timer und Vollbild

Der Mini-Timer zeigt die Restzeit in einem kleinen Fenster innerhalb der App. Die Fokusansicht lässt sich in den Vollbildmodus schalten. Beide Funktionen haben eigene Tastenkürzel, siehe Abschnitt 17.

## 4. Aufgaben

Die Aufgabenansicht bietet vier Darstellungen:

- **Liste:** nach Fälligkeit gruppiert
- **Kanban:** nach Status
- **Kalender:** nach Fälligkeit
- **Eisenhower:** Wichtig/dringend-Matrix

Aufgaben haben Titel, Beschreibung, Studienfach, Priorität, Fälligkeit, geschätzten Aufwand, Tags, Unteraufgaben und optional eine Wiederholung. Filter für Fach, Priorität, Suche und Ansichten helfen bei großen Listen. Eine Aufgabe kann direkt in den Fokus-Timer übernommen werden; nach dem Abschluss wird sie als erledigt markiert und die Lernzeit zugeordnet.

Wiederkehrende Aufgaben erzeugen nach dem Abschluss genau eine Folgeaufgabe. Das verhindert doppelte Einträge.

## 5. Studienmodule und Prüfungen

Unter **Studienmodule** verwaltest du Semester, Module, Themen und Lernziele. Module haben Farbe, ECTS, Dozent, Zeitraum und Themen. Mit den Vorlagen lassen sich typische Module samt Themen in einem Schritt anlegen. Archivierte Module bleiben erhalten, werden aber in der aktiven Ansicht ausgeblendet.

Unter **Prüfungen** legst du Klausuren, mündliche Prüfungen, Abgaben und Projektabnahmen an. Erfasst werden Datum, Uhrzeit, Raum, Fach, Schwierigkeit, Priorität, Wissensstand und geschätzter Lernaufwand. Die Prüfungsübersicht zeigt Countdown, investierte Zeit, Restaufwand, Themenfortschritt und eine Risikoeinschätzung.

Die Ampel bewertet den **Lernplan**, nicht die Bestehenschance:

- **Grün:** Der verbleibende Aufwand passt in die verfügbare Lernzeit.
- **Gelb:** Der Plan wird knapp; Puffer einplanen.
- **Rot:** Die verfügbare Zeit reicht voraussichtlich nicht aus.

**Probeklausuren** kannst du getrennt erfassen, bewerten und in eine echte Prüfung überführen. Sie dienen der Standortbestimmung und verändern keine Prüfungsnote automatisch.

## 6. Lernplaner

Der Lernplaner erstellt aus Prüfungen, Themen, Wissensständen und deiner verfügbaren Zeit einen Lernplan.

1. Unter **Studienmodule** Module und Themen pflegen.
2. Unter **Prüfungen** Datum, Aufwand, Priorität und Wissensstand eintragen.
3. Unter **Einstellungen → Prüfungsplanung** verfügbare Minuten pro Wochentag, Zeitfenster, Sitzungsdauer, Pausen und Puffer festlegen.
4. Im **Lernplaner** die Prüfungsübersicht prüfen und **Plan berechnen** wählen.
5. Die Vorschau zeigt Lernblöcke, Wiederholungen, freie Zeit und nicht platzierbare Zeit.
6. Mit **Plan übernehmen** werden die Blöcke in den Kalender geschrieben.

Der Planer erfindet keine Zeit. Reicht die verfügbare Zeit nicht, zeigt er die Lücke pro Prüfung an und überschreitet keine Tageslimits. Eine letzte Übernahme kann rückgängig gemacht werden. Prüfungsrelevante Einstellungen und Puffer werden in den Einstellungen gepflegt.

## 7. Kalender

Der Kalender bietet Tages-, Wochen-, Monats- und Semesteransicht. Einträge haben Kategorie, Fach, Datum, Uhrzeit, Ort und Beschreibung. Lernblöcke aus dem Planer, Prüfungen und Abgabefristen werden mit angezeigt.

- Termine per Drag-and-drop verschieben
- auf eine freie Fläche doppelklicken oder das Plus-Symbol verwenden, um einen Termin anzulegen
- Tagesansicht durch Klick auf die Tageszahl öffnen
- geplante Lernzeit und tatsächlich abgeschlossene Fokuszeit vergleichen
- Kalender als ICS exportieren oder ICS-Dateien importieren

Der ICS-Import ist kein Zwei-Wege-Sync. Änderungen in einem externen Kalender werden nicht automatisch zurück nach FocusFlow übertragen.

## 8. Statistiken und Journal

Die Statistikansicht wertet ausschließlich abgeschlossene Lernsitzungen und dokumentierte Aktivitäten aus. Filter für Zeitraum, Studienfach, Aufgabe und Thema gelten für die meisten Auswertungen.

Verfügbare Bereiche:

- **Übersicht:** Kennzahlen, Ziele, Zeitverlauf, Verteilung nach Fach
- **Verlauf:** tägliche und wöchentliche Entwicklung
- **Vergleich:** zwei Zeiträume gegenüberstellen
- **Berichte:** Zusammenfassung und Export
- **Journal:** Lernreflexionen und Sitzungsnotizen

Zusätzlich gibt es eine Heatmap, Fächervergleiche, Themenauswertung, persönliche Erkenntnisse und Lernziele. Exporte als CSV, JSON und PDF enthalten die tatsächlich berechneten Werte des gewählten Zeitraums. Fehlende Daten werden nicht durch Beispielwerte ersetzt.

## 9. Karteikarten

Karteikarten nutzen FSRS (Free Spaced Repetition Scheduler). Du legst Stapel und optional Unterstapel an und fügst Karten mit Vorder- und Rückseite, Markdown, Formeln, Code oder Lückentext hinzu.

- **Lernen:** fällige Karten bewerten; FSRS berechnet den nächsten Termin.
- **Karten:** Stapel durchsuchen, bearbeiten, aussetzen oder löschen.
- **Statistik:** fällige, neue, gelernte und schwierige Karten.
- **Import/Export:** CSV-Dateien mit gängigen Trennzeichen und Anführungszeichen.

Karten-Wiederholungen können XP vergeben. Die Kartenlernzeit wird getrennt von einer laufenden Fokussitzung erfasst, damit sie nicht doppelt in die Lernzeit eingeht.

## 10. Notizen, PDF und Lernarbeitsplatz

Der Bereich **Notizen** hat drei Reiter:

- **Notizen:** Markdown-Editor mit Vorschau, Ordnern, Favoriten, Fächern und Tags. Formeln, Tabellen und Codeblöcke werden dargestellt.
- **PDF-Reader:** lokale PDF-Dateien öffnen, Seiten anzeigen und Anmerkungen speichern.
- **Lernarbeitsplatz:** Notiz und PDF nebeneinander, um Inhalte direkt zu bearbeiten.

Die Suche findet Notizen lokal. PDFs und Bilder werden in `data/uploads/` gespeichert; sie verlassen den PC nicht.

## 11. Gewohnheiten und Ziele

Gewohnheiten können täglich oder wöchentlich stattfinden und manuell oder automatisch erfüllt werden. Automatische Gewohnheiten orientieren sich an echten Lernaktivitäten, zum Beispiel Lernminuten oder erledigten Aufgaben.

Die Übersicht zeigt heute erfüllte Gewohnheiten, aktuelle Serien, Rekorde und den Monatsverlauf. Der **Urlaubsmodus** pausiert die Serienbewertung für einen Zeitraum, ohne erfüllte Tage nachträglich als verpasst zu markieren. Ziele für Tag, Woche und Monat werden in den Einstellungen gepflegt.

## 12. Erfolge, Profil und Level

Unter **Erfolge & Profil** findest du:

- Profilname, Titel, Profilbild und Fortschritt zum nächsten Level
- gesammelte XP, Fokusmünzen und Erfolge
- XP-Verlauf, seltenste Erfolge und persönliche Rekorde
- Erfolge nach Kategorien und Freischaltstatus
- das Levelsystem mit 120 Stufen

Erfolge werden aus echten Aktivitäten freigeschaltet. Neue Erfolge werden beim Öffnen der Seite angezeigt. Titel lassen sich im Profil auswählen, sofern sie freigeschaltet sind. Gamification kann in den Einstellungen vollständig deaktiviert werden; die Lernfunktionen bleiben davon unberührt.

## 13. Lernzimmer

Das Lernzimmer ist eine visuelle Belohnung. Mit Fokusmünzen kaufst du Gegenstände im Shop, platzierst sie per Drag-and-drop im Raum und speicherst die Anordnung. Der Inventarbereich zeigt Besitz und Platzierung. Der Raum ist rein kosmetisch; er beeinflusst keine Statistiken, Noten oder Lernzeit.

## 14. Einstellungen

Die Einstellungen sind in Kategorien gegliedert:

- **Allgemein:** Startseite, Wochenbeginn, Nachfragen vor dem Löschen
- **Erscheinungsbild:** Theme (Dark, Light, AMOLED), Akzentfarbe, Schriftgröße, reduzierte Animationen, Hintergrundbild
- **Profil:** Name, Titel, Profilbild
- **Timer:** Standardmodus, Alarmton, Lautstärke, Ticken, Fokusumgebung, Lückenerkennung
- **Pomodoro:** Fokus- und Pausendauer, Runden, automatischer Phasenwechsel
- **Lernziele:** Tages-, Wochen- und Monatsziel, aktive Tage
- **Prüfungsplanung:** verfügbare Zeiten, Zeitfenster, Sitzungsdauer, Pausen, Puffer
- **Benachrichtigungen:** Timerende, Erinnerungen, tägliche Erinnerungszeit
- **Sounds:** globale Lautstärke und Stummschaltung
- **Tastenkürzel:** globale Kürzel ein- und ausschalten sowie belegen
- **Fokusregeln:** Regeln, Deep-Work-Verhalten und Browser-Erweiterung
- **Gamification:** XP-, Münz- und Erfolgseinstellungen
- **Datenschutz:** lokale Daten und optionales Ollama
- **Datenbank:** Integritätsprüfung, Größe, Datenverzeichnis
- **Backups:** automatische Sicherung, Aufbewahrung, manuelle Sicherung, Export, Import und Wiederherstellung
- **Import und Export:** vollständiges Backup, Kalender-ICS und weitere lokale Exporte

Änderungen werden erst mit **Speichern** übernommen. Einzelne Kategorien lassen sich auf ihre Standardwerte zurücksetzen.

## 15. Browser-Erweiterung (optional)

Die Erweiterung **FocusFlow Fokus-Schutz** blockiert während einer Fokussitzung ausgewählte Webseiten in Chrome und Edge. Sie ist optional; alle Funktionen der App bleiben ohne sie nutzbar. Installation, Profile, Erlaubnislisten und Grenzen stehen in [ERWEITERUNG.md](ERWEITERUNG.md).

Die Erweiterung blockiert nur Browserwebseiten. Andere Windows-Programme werden nicht beeinflusst.

## 16. Backup und Wiederherstellung

- **Automatisch:** standardmäßig einmal täglich, solange FocusFlow läuft. Die letzten 14 automatischen Sicherungen werden aufbewahrt; die Anzahl ist einstellbar.
- **Manuell:** **Einstellungen → Backups → Backup jetzt erstellen**.
- **Export:** eine Sicherung als ZIP herunterladen; sie enthält Datenbank und Uploads.
- **Import:** eine ZIP-Datei einlesen und anschließend wiederherstellen.
- **Wiederherstellung:** ersetzt den aktuellen Datenstand. Vorher wird automatisch ein Sicherheitsbackup erstellt.

Details, der Ablauf mit `backup.bat` und die manuelle Sicherung stehen in [BACKUP.md](BACKUP.md).

## 17. Tastenkürzel

Standardbelegung, änderbar unter **Einstellungen → Tastenkürzel**:

| Taste | Funktion |
|---|---|
| `Leertaste` | Timer starten oder pausieren (Fokus-Seite) |
| `F` | Vollbild der Fokusansicht |
| `M` | Mini-Timer öffnen oder schließen |
| `N` | Schnellnotiz während der Sitzung |
| `T` | Neue Aufgabe anlegen |
| `Strg+K` | Globale Suche öffnen |
| `Esc` | Dialog, Suche oder Vollbild schließen |

Die Kürzel gelten nur, wenn FocusFlow das aktive Fenster ist und kein Eingabefeld den Fokus hat. Tastenkürzel von Browser und Betriebssystem werden nicht überschrieben.

## 18. Globale Suche und Tastaturbedienung

`Strg+K` öffnet die Befehlspalette. Sie durchsucht Seiten, Module, Aufgaben, Prüfungen, Notizen und Karteikarten und bietet Schnellaktionen an. Dialoge lassen sich mit `Esc` schließen. Formulare und Buttons sind per Tabulatortaste erreichbar; die App achtet auf sichtbare Fokusrahmen.

## 19. Datenschutz und lokale Daten

- Alle Daten liegen in `data/` auf deinem PC.
- Kein Login, keine Cloud, keine Telemetrie und keine externen Schrift- oder Analysedienste.
- Der Server ist nur lokal erreichbar.
- Uploads werden lokal gespeichert.
- Das optionale Ollama-Modell wird nur bei ausdrücklicher Nutzung und gegen die eingestellte lokale Adresse angesprochen.
- Lösche den Ordner `data/` nur nach einer Sicherung. Ohne Sicherung sind gelöschte Daten nicht wiederherstellbar.

## 20. Hilfe bei Problemen

1. Prüfen, ob der Server läuft: `http://localhost:3000/api/health`.
2. Unter **Einstellungen → Datenbank** die Integrität prüfen.
3. Bei Timerproblemen die Seite neu laden; der Serverzustand bleibt erhalten.
4. Bei Darstellungsproblemen `Strg+F5` drücken.
5. Bei Startproblemen die Hinweise in [INSTALLATION.md](../INSTALLATION.md) lesen.
6. Vor Reparaturversuchen eine Sicherung erstellen.
