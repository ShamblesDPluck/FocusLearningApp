# FocusFlow – Backup und Wiederherstellung

## Was gesichert wird

Eine vollständige FocusFlow-Sicherung enthält:

- die SQLite-Datenbank mit Einstellungen, Modulen, Aufgaben, Sitzungen, Statistiken, Karten, Notizen und Gamification-Daten
- alle Uploads aus `data/uploads/`, zum Beispiel PDFs, Profilbilder und Hintergrundbilder
- ein Manifest mit Erstellungszeitpunkt, Art der Sicherung und Anzahl wichtiger Datensätze

Nicht enthalten sind Programmdateien, `node_modules` und der Browserzustand. Für eine vollständige Wiederherstellung brauchst du zusätzlich den Projektordner in einer kompatiblen Version.

## Automatische Backups

FocusFlow erstellt standardmäßig **höchstens einmal pro Kalendertag** automatisch ein Backup, solange der Server läuft. Der Zeitplan wird beim Start und danach regelmäßig geprüft. Ist der PC aus, findet kein Backup statt.

Einstellungen unter **Einstellungen → Backups**:

- **Automatisches Backup:** ein- oder ausschalten
- **Aufbewahrung automatischer Backups:** Standard 14, einstellbar von 1 bis 100
- **Speicherort:** wird im Bereich Backups angezeigt, standardmäßig `data/backups/`

Die Aufbewahrungsgrenze gilt für automatische Backups und Sicherheitsbackups vor Wiederherstellungen. Manuelle Backups bleiben erhalten, bis du sie löschst. Zusätzlich legt FocusFlow vor Datenbankmigrationen eine Sicherung der reinen Datenbankdatei an.

## Manuelles Backup über die Oberfläche

1. **Einstellungen → Backups** öffnen.
2. **Backup jetzt erstellen** anklicken.
3. Warten, bis die Sicherung in der Liste erscheint.
4. Für eine Kopie außerhalb des PCs **Export** wählen. Die ZIP-Datei enthält Datenbank und Uploads.
5. Die ZIP-Datei an einem sicheren Ort ablegen, zum Beispiel auf einem externen Datenträger.

Die Sicherung wird im laufenden Betrieb konsistent erstellt: FocusFlow checkt vor dem Kopieren das SQLite-WAL und kopiert anschließend Datenbank und Uploads.

## backup.bat

`backup.bat` ist die Windows-Kurzlösung für eine konsistente Sicherung. Der Server darf dabei weiterlaufen; das Skript nutzt die Online-Backup-Funktion von SQLite.

1. `backup.bat` doppelklicken.
2. Das Skript erstellt im Projektordner `backup/` einen neuen Ordner `FocusFlow-Backup-<Datum>_<Uhrzeit>/` mit Datenbank, Uploads und `manifest.json`.
3. Der genaue Ablageort wird im Fenster angezeigt.
4. Den Ordner bei Bedarf als ZIP komprimieren und zusätzlich außerhalb des Projektordners kopieren.

`backup.bat` löscht keine alten Sicherungen im Ordner `backup/`. Räume diesen Ordner selbst auf und behalte mehrere Generationen. Wenn das lokale Backup-Werkzeug fehlt, versucht das Skript die laufende Backup-API zu nutzen; ist FocusFlow nicht erreichbar, entsteht eine Notfallsicherung des gesamten `data/`-Ordners als ZIP. Eine Notfallsicherung bei laufendem Server ist weniger sauber als die Online-Sicherung und nur für den Ausnahmefall gedacht.

Wichtig: Eine laufende SQLite-Datenbank darf nicht einfach während des Schreibens mit einem beliebigen Kopierbefehl gesichert werden. Nutze deshalb die Backup-Funktion in der App, `backup.bat` oder eine Sicherung des gesamten Ordners `data/` bei beendetem FocusFlow.

## Manuelle Sicherung ohne App

1. `stop.bat` ausführen und sicherstellen, dass kein FocusFlow-Prozess mehr läuft.
2. Den gesamten Ordner `data/` kopieren, nicht nur einzelne Dateien.
3. Die Kopie als ZIP oder Ordner an einem sicheren Ort ablegen.
4. Optional die Datenbank separat prüfen, zum Beispiel mit einem SQLite-Werkzeug. Für den normalen Gebrauch ist die ZIP-Sicherung über die App der sichere Weg.

Die Datenbankdatei allein enthält keine Uploads. Wenn du PDFs oder Bilder benötigst, sichere immer auch `data/uploads/` oder nutze die vollständige Backup-Funktion.

## Wiederherstellung über die Oberfläche

1. **Einstellungen → Backups** öffnen.
2. Bei Bedarf eine ZIP-Datei über **Importieren** einlesen.
3. Bei der gewünschten Sicherung **Wiederherstellen** wählen.
4. Die Sicherheitsabfrage bestätigen.
5. FocusFlow erstellt automatisch ein Sicherheitsbackup des aktuellen Stands, ersetzt Datenbank und Uploads und lädt die Seite neu.

Nach der Wiederherstellung prüfen:

- Dashboard und Statistiken zeigen plausible Werte.
- **Einstellungen → Datenbank** meldet eine konsistente Datenbank.
- PDFs und Bilder lassen sich öffnen.
- Ein neues Backup lässt sich erstellen.

## Manuelle Wiederherstellung

Nur verwenden, wenn die Oberfläche nicht erreichbar ist:

1. `stop.bat` ausführen.
2. Den aktuellen Ordner `data/` zur Sicherheit umbenennen, zum Beispiel in `data-vor-restore/`.
3. Die gesicherte Datenbank als `data/focusflow.db` zurückkopieren.
4. Den gesicherten Upload-Ordner als `data/uploads/` zurückkopieren.
5. `start.bat` ausführen und die Integritätsprüfung unter **Einstellungen → Datenbank** ausführen.

Eine mit `backup.bat` erstellte Ordnersicherung kann alternativ als ZIP verpackt und über **Einstellungen → Backups → Importieren** eingelesen werden; die ZIP-Datei muss dabei `focusflow.db` im Wurzelverzeichnis enthalten.

Entferne dabei keine Sicherungsdateien, solange die Wiederherstellung nicht geprüft ist. Bei Unsicherheit ist die Wiederherstellung über die App vorzuziehen.

## Aufbewahrung und empfohlene Routine

- **Täglich:** automatisches Backup eingeschaltet lassen.
- **Wöchentlich:** eine aktuelle ZIP-Sicherung auf einen externen Datenträger kopieren.
- **Vor Updates:** manuelles Backup erstellen und zusätzlich exportieren.
- **Vor manuellen Datenbankeingriffen:** `stop.bat`, vollständige Kopie von `data/`, erst danach ändern.
- **Ordner `backup/`:** regelmäßig prüfen und alte `backup.bat`-Sicherungen selbst entfernen; die automatische Aufbewahrungsgrenze gilt nur für `data/backups/`.
- **Mindestens drei Generationen** aufbewahren: aktuell, vorherige Woche, ältere stabile Sicherung.
- **Regelmäßig testen:** eine Sicherung importieren und in einer Testumgebung wiederherstellen. Ein ungeprüftes Backup ist keine verlässliche Sicherung.

## Speicherplatz und Fehler

- Backups können durch PDFs und Bilder groß werden. Prüfe freien Speicherplatz vor einer Wiederherstellung.
- Schlägt ein Backup fehl, zuerst den Server neu starten und den Fehler erneut prüfen.
- Bei einer beschädigten Sicherung meldet FocusFlow einen Fehler. Verwende dann eine ältere Sicherung und versuche nicht, die defekte Datei mit Gewalt zu öffnen.
- Bei einem vollen Datenträger zuerst Platz schaffen und ein neues Backup erstellen. Lösche nicht die letzte intakte Sicherung.

## Datenschutz

Backups enthalten persönliche Lern- und Profildaten. Bewahre sie geschützt auf, teile sie nicht in Cloud-Ordnern ohne eigene Verschlüsselung und lösche alte Sicherungen bewusst. FocusFlow überträgt keine Backups automatisch.
