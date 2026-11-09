# Store-Unterlagen Sprachblüte (Stand 29.10.2026)

Alles, was der App Store für die Veröffentlichung braucht. Google Play entfällt: Android wurde
am 09.11.2026 entfernt.
Texte für Apple stehen in `store.config.json` (Projektwurzel) und gehen mit
`npx eas metadata:push` direkt zu App Store Connect. Screenshots lädst du selbst hoch
(Apple bietet dafür keinen Weg ohne deine Anmeldung).

## Inhalt

| Datei / Ordner | Wofür |
| --- | --- |
| `screenshots/ios/de-DE`, `en-US` | iPhone 6,9″ (1290 × 2796, Dateien `…_iphone-1290x2796.jpg`), je 6 Bilder |
| `screenshots/ios-6.3/de-DE`, `en-US` | iPhone 6,1″/6,3″ (1206 × 2622), falls App Store Connect dieses Feld verlangt |
| `../store.config.json` | Apple: Texte in de/en/es/th, Kategorie Bildung, Altersfreigabe |
| `app-review-notes.txt` | Hinweise für Apples Prüfer (englisch), zum Einfügen in App Store Connect |

Screenshots zeigen die echte App (Statusleiste bereinigt).
Den Shadowing-Vergleich nach einer Aufnahme zeigen sie noch nicht; ein echter iPhone-Screenshot
davon kann später als siebtes Bild dazu.

## App Store (iPhone)

1. Texte übertragen: im Projektordner `npx eas metadata:push` ausführen. Es fragt nach deiner Apple-ID,
   dem Passwort und dem Code auf dem iPhone (das kann nur du eingeben).
2. App Store Connect → Sprachblüte → Version 1.0:
   - Screenshots „iPhone 6,9″“: Bilder aus `screenshots/ios/de-DE` (Deutsch) und `en-US` (Englisch) hineinziehen.
     Spanisch und Thai übernehmen sonst die deutschen.
   - Build: **9** auswählen (enthält Shadowing und Worterkennung).
   - Informationen zur App-Prüfung: Vorname Nico, Nachname Jaschinski, E-Mail jaschinski97@gmail.com,
     deine **Telefonnummer**, „Anmeldung erforderlich“ aus. Den Text aus `app-review-notes.txt` ins Feld
     „Anmerkungen“ kopieren. (`eas metadata` überträgt diesen Block nur mit Telefonnummer.)
3. App-Datenschutz: „Daten werden nicht erfasst“. Datenschutz-URL ist gesetzt.
4. Preise und Verfügbarkeit: kostenlos, alle Länder.
5. Altersfreigabe: Fragebogen in App Store Connect ausfüllen, überall „Nein/Keine“ (auch „Soziale Medien“,
   Nutzerinhalte, Chat). `eas metadata` kann ihn nicht mehr setzen, Apple hat neue Pflichtfragen.
6. EU (Digital Services Act): Händlerstatus angeben. Ohne Einnahmen und als Privatperson in der Regel
   „kein Händler“; als Händler würden Adresse und Telefon öffentlich angezeigt. Deine Entscheidung.
7. „Zur Prüfung einreichen“. Veröffentlichung: automatisch direkt nach der Freigabe (seit 29.10.2026).
