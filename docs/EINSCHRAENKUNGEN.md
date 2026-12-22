# FocusFlow – Einschränkungen und Grenzen

FocusFlow ist bewusst als lokale Einzelplatzanwendung gebaut. Die folgenden Grenzen sind keine versteckten Fehler, sondern Teil des Designs.

## Betrieb und Daten

- **Nur ein Arbeitsplatz:** Die App ist für einen einzelnen PC und einen einzelnen Nutzer gedacht. Es gibt keine Benutzerkonten, Rollen oder getrennten Profile.
- **Keine Cloud:** Es gibt keine Synchronisierung, kein Online-Backup und keinen Zugriff von anderen Geräten. Ein Wechsel des PCs erfordert eine Sicherung und eine manuelle Wiederherstellung.
- **Lokaler Server nötig:** Die Oberfläche ist eine Web-App. Für aktuelle Daten und Änderungen muss der lokale FocusFlow-Server laufen. Ein installiertes PWA-Symbol ist kein eigenständiger Offline-Ersatz für den Server.
- **SQLite:** Alle Daten liegen in einer lokalen SQLite-Datenbank. Das ist schnell und wartungsarm, aber nicht für gleichzeitige Schreibzugriffe vieler Nutzer oder Netzwerkfreigaben ausgelegt.
- **Loopback:** Der Server bindet standardmäßig nur an `127.0.0.1`. Zugriff aus dem lokalen Netzwerk ist nicht vorgesehen.
- **Ein Datenordner:** Datenbank, Uploads und Backups liegen standardmäßig unter `data/`. Wird dieser Ordner gelöscht, sind die Daten ohne Sicherung verloren.

## Datenrettung

- Es gibt **keine Garantie auf Datenrettung**. Fehlerhafte Dateisysteme, Viren, versehentliches Löschen, defekte Hardware oder ein manuell beschädigter Datenordner können Daten unwiederbringlich zerstören.
- Automatische Backups schützen nur, solange die App läuft und der Backupordner intakt ist. Sie liegen standardmäßig auf demselben Datenträger wie die Datenbank.
- Bewahre mindestens eine Sicherung außerhalb des Projektordners und idealerweise auf einem anderen Datenträger auf.
- Eine Wiederherstellung ersetzt den aktuellen Datenstand. Vorher wird ein Sicherheitsbackup erstellt, aber auch dieses kann fehlschlagen, wenn der Datenträger voll oder beschädigt ist.

## Browser und Plattform

- **Windows:** Die Startskripte und die Anleitung sind auf Windows 10/11 ausgelegt. Der Server selbst ist plattformunabhängig, wird aber nicht für andere Betriebssysteme supportet.
- **Browser:** Benötigt einen aktuellen Browser. Die PWA-Installation hängt vom Browser ab; nicht jeder Browser bietet denselben Installationsumfang.
- **Keine native Desktop-App:** FocusFlow ist keine EXE mit Systemintegration, Tray-Symbol oder Autostart-Dienst. Es ist eine lokale Web-App mit Startskripten.
- **Keine Mobile-App:** Die Oberfläche ist responsive, aber es gibt keine Android- oder iOS-App und keine mobile Synchronisierung.

## Browser-Erweiterung

- Nur **Chrome und Microsoft Edge** mit Manifest V3. Andere Browser werden nicht unterstützt.
- Blockiert ausschließlich Webseiten. Desktop-Programme, Spiele, Discord, Spotify oder Betriebssystemfunktionen werden nicht blockiert.
- Die Erweiterung ist optional und benötigt den laufenden lokalen Server. Ist er nicht erreichbar, werden keine neuen Sperren aktiviert.
- Inkognito-Fenster werden nur berücksichtigt, wenn die Erweiterung dafür ausdrücklich freigegeben wurde.
- Änderungen an Fokusstatus oder Profilen werden erst bei der nächsten Synchronisierung wirksam, in der Regel innerhalb von etwa 30 Sekunden.

## Kalender und Austausch

- ICS-Import und ICS-Export sind Dateiaustausch, kein Live-Sync.
- Externe Kalenderänderungen werden nicht automatisch übernommen.
- Wiederkehrende externe Termine werden nur im Rahmen des unterstützten ICS-Imports abgebildet.
- FocusFlow ist kein Kalender-Client und verwaltet keine E-Mail- oder Einladungsfunktionen.

## KI und Ollama

- Die optionale KI-Funktion nutzt **Ollama** auf einer lokalen Adresse. Sie ist standardmäßig deaktiviert.
- Ohne installiertes und laufendes Ollama-Modell ist sie nicht verfügbar.
- Antworten eines Sprachmodells können falsch, unvollständig oder veraltet sein. Sie sind keine fachliche Prüfungsberatung.
- FocusFlow sendet keine Daten an einen Cloud-KI-Dienst. Wenn du in Ollama eine andere, externe Adresse einträgst, liegt die Verantwortung für diese Verbindung bei dir.

## Planung und Gamification

- Der Lernplaner rechnet mit deinen Angaben zu Aufwand, Wissensstand und verfügbarer Zeit. Falsche Eingaben führen zu einem falschen Plan.
- Die Risikoampel bewertet nur die zeitliche Machbarkeit des Plans. Sie ist **keine Bestehensprognose** und keine Note.
- Statistiken zeigen nur erfasste Daten. Nicht gestartete oder abgebrochene Sitzungen fehlen bewusst.
- Gamification, XP, Level, Erfolge und Fokusmünzen sind Motivationselemente ohne finanziellen oder akademischen Wert. Sie lassen sich deaktivieren.
- Das Lernzimmer ist rein kosmetisch.

## Backups und Aufbewahrung

- Automatische Backups laufen höchstens einmal pro Kalendertag und nur, solange die App geöffnet ist. Ist der PC aus, läuft kein Backup.
- Standardmäßig werden 14 automatische Backups aufbewahrt. Manuelle Backups werden nicht automatisch gelöscht.
- Backups können groß werden, wenn viele PDFs oder Bilder hochgeladen wurden. Der verfügbare Speicherplatz muss ausreichen.
- Eine Sicherung ersetzt keine externe Datensicherung des gesamten PCs.

## Support und Gewährleistung

- FocusFlow wird als lokales Projekt ohne Cloud-Support betrieben. Es gibt keinen Helpdesk und keine Wiederherstellungsgarantie.
- Vor Updates, Migrationen und manuellen Eingriffen gilt: erst sichern, dann ändern.
- Die mitgelieferten Skripte ändern keine Systemeinstellungen und benötigen keine Administratorrechte. Sie können jedoch Dateien im Projektordner und in `data/` anlegen, ändern oder löschen, wenn du entsprechende Aktionen auslöst.
