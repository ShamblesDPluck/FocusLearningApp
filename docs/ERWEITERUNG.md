# FocusFlow Browser-Erweiterung – Installation und Bedienung

Die optionale Erweiterung **FocusFlow Fokus-Schutz** blockiert ausgewählte Webseiten in Google Chrome und Microsoft Edge, solange in FocusFlow eine Fokussitzung läuft. Sie arbeitet vollständig lokal, benötigt keinen Store und keine Cloud. FocusFlow ist auch ohne Erweiterung vollständig nutzbar.

## Voraussetzungen
- Google Chrome oder Microsoft Edge (aktuelle Version, Manifest V3).
- FocusFlow läuft lokal unter `http://localhost:3000` (oder `http://127.0.0.1:3000`).
- Der Ordner `extension/` aus diesem Projekt.

## Manuelle Installation (Chrome)
1. Starte FocusFlow über `start.bat`.
2. Öffne in Chrome die Adresse `chrome://extensions`.
3. Schalte oben rechts den **Entwicklermodus** ein.
4. Klicke auf **Entpackte Erweiterung laden**.
5. Wähle den Ordner `extension` im FocusFlow-Projektordner aus.
6. Die Erweiterung erscheint als **FocusFlow Fokus-Schutz**. Optional kannst du sie über das Puzzle-Symbol an die Symbolleiste anheften.

## Manuelle Installation (Microsoft Edge)
1. Öffne `edge://extensions`.
2. Schalte den **Entwicklermodus** ein (linke Seitenleiste).
3. Klicke auf **Entpackte Erweiterung laden**.
4. Wähle den Ordner `extension` aus.
5. Bestätige die Erweiterung und hefte sie optional an.

## Erweiterung mit FocusFlow verbinden
1. Öffne FocusFlow und gehe zu **Einstellungen → Fokusregeln**.
2. Scrolle zum Abschnitt **Browser-Erweiterung** und kopiere das angezeigte Token (falls noch keins da ist, wird es automatisch erzeugt).
3. Öffne die Erweiterungsoptionen: Rechtsklick auf das Symbol → **Optionen** (oder in `chrome://extensions` auf **Details → Erweiterungsoptionen**).
4. Prüfe die lokale Adresse: `http://localhost:3000`.
5. Klicke bei **Erweiterungs-Token** auf **Abrufen** – oder füge das kopierte Token ein.
6. Aktiviere **Fokus-Schutz aktivieren** und klicke auf **Speichern & synchronisieren**.
7. Der Status oben rechts sollte nun **Bereit** anzeigen.

Alternativ erkennt die Erweiterung das Token auch ohne Kopieren über die Schaltfläche **Abrufen**, solange FocusFlow unter der eingetragenen Adresse erreichbar ist.

## Verwendung
- Starte in FocusFlow unter **Fokus** eine Sitzung (z. B. Pomodoro).
- Während der Fokusphase blockiert die Erweiterung alle Webseiten, die im aktiven Sperrprofil stehen. Ruft man eine solche Seite auf, erscheint die FocusFlow-Blockierseite mit Restzeit, Lernziel und Fortschritt.
- In **Pausen** (Pomodoro) ist die Blockierung automatisch ausgesetzt.
- Über **Zurück zum Fokus-Timer** öffnest du FocusFlow.
- Über **Sitzung bewusst beenden** kannst du die Sitzung nach einer Sicherheitsabfrage beenden; die Blockierung wird sofort aufgehoben.
- Die Erweiterung synchronisiert sich alle 30 Sekunden sowie beim Öffnen, bei Fokusänderungen und über **Jetzt synchronisieren**.

## Sperrprofile, Erlaubnislisten und Ausnahmen
In den Erweiterungsoptionen kannst du beliebig viele Profile anlegen:
- **Blockierliste:** eine Domain (`youtube.com`) oder ein Pfad (`youtube.com/feed`) pro Zeile.
- **Erlaubnisliste:** Einträge, die trotz Blockierliste nie blockiert werden (z. B. `youtube.com/feed/subscriptions`).
- **Ausnahmen für bestimmte URLs:** zusätzliche freigegebene Domains oder Pfade.
- Erlaubnisliste und Ausnahmen haben immer Vorrang vor der Blockierliste.
- Mitgeliefert werden die Profile **Standard – Soziale Medien** (YouTube, Instagram, TikTok, Reddit, Twitch, X, Facebook) und **Streng – Alle Ablenkungen**.

## Zeitlich begrenzte Sperren
Im Abschnitt **Zeitlich begrenzte Sperren** kannst du eine Domain und eine Dauer in Minuten eintragen. Solche Sperren gelten unabhängig vom Fokus-Timer, bis die Zeit abgelaufen ist. Nach dem Hinzufügen oder Entfernen speichern.

## Blockierstatistik
Jeder Aufruf der Blockierseite wird lokal in FocusFlow gezählt. Die Erweiterungsoptionen zeigen die Gesamtzahl, die heutige Zahl und die häufigsten Domains. Die gleiche Statistik findest du in FocusFlow unter **Einstellungen → Fokusregeln → Browser-Erweiterung**.

## Berechtigungen – warum sie nötig sind
| Berechtigung | Zweck |
|---|---|
| `storage` | Speichert Profile, Token und Einstellungen lokal in der Erweiterung. |
| `alarms` | Regelmäßige Synchronisation mit dem Fokus-Timer (alle 30 Sekunden) und Aufheben abgelaufener Sperren. |
| `declarativeNetRequest` | Leitet blockierte Webseiten auf die lokale Blockierseite um (Manifest-V3-Ersatz für alte WebRequest-Sperren). |
| `tabs` | Erkennt die aufgerufene Adresse für die Statistik und kann die ursprüngliche Seite nach dem Ende der Sitzung wieder öffnen. |
| `<all_urls>` (Host-Berechtigung) | Ist technisch nötig, damit frei konfigurierbare Webseiten umgeleitet werden können. Die Erweiterung kontaktiert ausschließlich den lokalen FocusFlow-Server; es gibt keine externen Aufrufe. |

## Grenzen und Hinweise
- Die Erweiterung blockiert **nur Webseiten in Chrome/Edge**. Andere Windows-Programme (z. B. Steam, Discord-App, Spiele) werden nicht beeinflusst oder blockiert.
- Ist der FocusFlow-Server nicht erreichbar, werden keine neuen Sperren aktiviert; bereits bestehende Regeln werden bei der nächsten erfolgreichen Synchronisation entfernt. Die Blockierseite weist auf den Verbindungsfehler hin.
- Wird die Sitzung direkt in FocusFlow beendet oder pausiert, hebt die Erweiterung die Blockierung bei der nächsten Synchronisation auf (spätestens nach etwa 30 Sekunden).
- Inkognito-Fenster werden nur berücksichtigt, wenn die Erweiterung in den Erweiterungsdetails ausdrücklich für den Inkognito-Modus zugelassen wird.
- Nach einem Update der Erweiterungsdateien in `chrome://extensions` bzw. `edge://extensions` auf **Aktualisieren** klicken.
- Die Erweiterung ist optional. Ohne sie funktionieren alle Funktionen von FocusFlow weiterhin vollständig. Die Abschweifungsablage auf der Fokus-Seite bietet eine integrierte Alternative.
