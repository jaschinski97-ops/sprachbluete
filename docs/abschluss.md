# Abschlussplan Sprachblüte

Stand: 09.11.2026. Version 1.2.0 (Build 11) liegt bei Apple zur Prüfung. Bis zur Freigabe ändert sich nichts an der App.

Zweck: Das Projekt hat ein Ziel, ab dem aufgehört wird. Ohne dieses Ziel wächst es mit jeder Ergänzung weiter, weil sich jede Ergänzung
mit 9 Lernsprachen und 12 App-Sprachen vervielfacht. Dieses Dokument legt fest, was „fertig“ heißt, was nicht mehr hineinkommt und wie die
Arbeit danach aussieht. Die Begründung aus der Forschung steht in `docs/forschung-und-app.md`.

Die Schwellen unten sind Vorschläge des Entwicklers und der KI, nicht aus der Forschung abgeleitet. Sie dürfen geändert werden, aber
bewusst und mit einem Satz Begründung hier.

## 1. Das Versprechen

Sprachblüte ist ein Offline-Trainer für die ersten Wörter und Alltagsgespräche in neun Sprachen, für Einsteiger und für alle, die Gelerntes
festigen und nicht verlernen wollen. Die App ersetzt weder Kurs noch Gespräch mit Menschen und bescheinigt keine GER-Stufe.

Warum dieser Umfang reicht: Nach einer Studie genügen für das Hörverstehen etwa 95 % bekannte Wörter, das sind 2.000–3.000 Wortfamilien
(van Zeeland & Schmitt 2013). Für das Lesen echter Texte braucht man 98 % und damit ein Vielfaches. Das ist kein Ziel einer Einsteiger-App.
Der Pfad hat 50 Kapitel je Sprache, geschätzt rund 30 Stunden. Keine App führt allein in eine Sprache; sie kann einen guten Einstieg bieten.

## 2. Nicht-Ziele (gelten bis zum Entscheidungstor in Abschnitt 5)

- B1/B2-Ausbau (rund 1.000 Wörter und 50 Dialoge je Sprache mehr).
- Neue Lernsprachen und neue App-Sprachen.
- Android: am 09.11.2026 entfernt (Nutzerentscheidung), siehe `CHANGELOG.md`.
- Prüfung durch Muttersprachler: bewusst nicht Teil des Plans (Nutzerentscheidung 09.11.2026).
- KI-Gespräch oder anderes Online-Sprechen.
- Zweite Stimme, neue Übungsarten, neue Spielmechanik.
- Aufteilung von `catalog.json`: erst nötig, wenn Inhalt wächst. Ohne neuen Inhalt bleibt die geschützte Pipeline unberührt.

## 3. Der Abschluss und zwei Tore

Mindest-Ende: Version 1.2.0 ist freigegeben und es kommt nichts Neues hinein. Die App kann dann so bleiben, wie sie ist.
Die zwei Tore unten sind der Weg, sicherer zu werden, ob die App wirkt und sauber läuft. Sie sind kein Zwang.

### Tor 1: Wirkung (Pilot)

- [ ] 6–10 Lernende, 2 Sprachen (Vorschlag: Thai als Sprache mit eigener Schrift und Tönen, Spanisch als lateinisch geschriebene Sprache).
- [ ] 4–6 Wochen über TestFlight, Ziel etwa 10 Minuten am Tag.
- [ ] Test vorher, nachher und nach einer Pause von etwa 4 Wochen: je 40 Wörter erkennen bzw. schreiben und 10 Sätze zum Hören.
- [ ] Drei Fragen: Hast du weitergemacht? Was hat genervt? Wo wusstest du nicht, was als Nächstes kommt?
- [ ] Mindestens 6 von 10 nutzen die App in Woche 4 noch.

Grund: Wir haben keine Telemetrie und keinen Test mit echten Lernenden. Studien zu Apps zeigen große Effekte bei Vokabeln, vor allem bei
Studien von mindestens 10 Wochen (Zhou u. a. 2025; Liu u. a. 2025). Ein 4–6-Wochen-Pilot kann die Langzeitwirkung nicht beweisen, aber zeigen, ob
Menschen dabeibleiben und ob der geführte Weg verständlich ist. Die App bleibt offline: Jede Messung ist ein manueller Test außerhalb der App.

### Tor 2: Technik und Ehrlichkeit

- [ ] Mikrofon und Spracherkennung auf einem echten iPhone prüfen.
- [ ] iOS: Audiokategorie während der Aufnahme prüfen (`src/lib/audio-mode.ts`).
- [ ] Store-Bildschirmfotos auf das neue Aussehen von 1.2 umstellen.
- [ ] Beschriftung „Profi“ überdenken: Es sind rund 200 Wörter und keine C1/C2-Stufe. Die Inhaltsstufen bescheinigen kein Sprachniveau.
- [ ] Entscheiden, ob die neueren Sprachen (fr, pt, it, zh, ja) im Store als „Beta“ gekennzeichnet werden.
- [ ] Tests und Typen grün, Übergabenotiz in `GEMINI.md` aktuell.

## 4. Wartungsmodus

Erlaubt:
- Fehlerkorrekturen aus dem Pilot und aus Meldungen von Nutzern.
- Pflichtupdates der Plattform, zum Beispiel Expo-SDK und iOS-Vorgaben von Apple, voraussichtlich ein paar Tage im Jahr (Schätzung).

Alles andere kommt auf die Parkplatz-Liste (Abschnitt 6). Sie wird einmal im Quartal gesichtet. Eine Ergänzung kommt nur hinein, wenn sie mit
Daten aus dem Pilot oder aus Meldungen begründet ist und ihre Multiplikatoren nennt: Wie viele Sprachen, wie viele App-Sprachen, wie viel Ton,
wie viel Katalog. Ein Vorschlag ohne diese Angaben wird nicht geprüft.

## 5. Entscheidungstor nach dem Pilot

| Beobachtung | Folge |
|---|---|
| Teilnehmer springen früh ab | Lokale Erinnerung und kürzere Heute-Seite statt mehr Inhalt. Zu Erinnerungen wurde keine belastbare Studie gefunden; das ist eine Schlussfolgerung aus dem Prinzip, dass Wiederholen nur wirkt, wenn man wiederkommt. |
| Teilnehmer kommen durch und wollen mehr | Zuerst die fehlenden Anfänger-Dialoge (siehe Abschnitt 7), dann die Aufteilung von `catalog.json`, erst danach B1. |
| Hören oder Sprechen fällt im Test schwach aus | Hör-Tempo-Runde und Chunks aus der Parkplatz-Liste vorziehen. |
| Das Rollenspiel wird als lästig genannt | Aus dem Pflichtweg nehmen (7 statt 8 Schritte), unter „Frei üben“ lassen. |

## 6. Parkplatz-Liste

Nur Ideen, keine Aufträge.

| Idee | Kosten und Hinweise |
|---|---|
| Hör-Tempo-Runde (Clip hören, in 60 Sekunden zwischen zwei Bedeutungen wählen) | Rund 1 Tag, vorhandene Clips, Bestwert unter dem Präfix `tempo-best:`. Nutzt `tempo-round.ts`. |
| Satz-Tempo-Runde | Wie oben mit Dialogsätzen. |
| „Dialog nochmal, schneller“ mit Stoppuhr | Neuer Speicherschlüssel unter `tempo-best:`. |
| Chunks (3–5 Redemittel je Dialog) | Grob 6 MB Katalog und 30 MB Clips bei etwa 1.800 Chunks. KI-Lauf durch den Nutzer. Neue Kartenarten berühren geschützte Lernplanung. |
| Rollenspiel als Lückenversion | Nur die Schlüsselphrase ergänzen statt 12–15 Wörter aus dem Kopf. |
| Zweite Stimme für Dialoge (z. B. Charon) | Bezahlter Lauf durch den Nutzer. Rund 5.000 Dialogclips. |
| Clips kleiner kodieren (derzeit etwa 65 kbps) | Ändert Hashes und Ton-Messung. Erst nach Hörtest, geschützte Pipeline. |
| Hörclips aus dem Git nehmen | Das Repo hat 1,8 GB, davon 989 MB Clips. Die Sprachpakete enthalten sie bereits. Braucht Entscheidung zu LFS oder Ignorieren. |
| Wegweiser nach außen | Eine kurze Liste mit Lesestoffen und Gesprächspartnern je Sprache auf der Webseite. Kein App-Update nötig. |

## 7. Gemessene Ausgangslage (09.11.2026)

- 17.533 Wörter: Thai 1.995, Englisch 1.973, Spanisch 1.934, Deutsch 1.958, Französisch 1.920, Portugiesisch 1.924, Italienisch 1.932, Chinesisch 1.946, Japanisch 1.951.
- 450 Dialoge (50 je Sprache: 25 Anfänger, 15 Fortgeschritten, 10 Profi), 40.038 Hörclips (alle mit Stimme Kore), 616 Bilder (alle konkreten Begriffe).
- Die Kapitel decken nur rund 1.000 von rund 1.950 Wörtern je Sprache: Anfänger 500 von rund 1.170, Fortgeschritten rund 300 von rund 585, Profi alle.
  Die übrigen Wörter gibt es als Karten mit Beispielsatz. Die einzige echte Inhaltslücke liegt also bei den Anfängern. Müssten Dialoge ergänzt werden,
  dann rund 35 Anfänger-Dialoge je Sprache (315 insgesamt, grob 14 MB Katalog und 170 MB Ton).
- `catalog.json`: 95 MB bei einem Dateilimit von 100 MiB bei GitHub. Jede größere Inhaltsergänzung löst die Aufteilung aus.
- Medienbudget 1.280 MiB, belegt rund 989 MiB.
- Repo: `.git` 1,8 GB (GitHub empfiehlt unter 1 GB, ideal darunter, unter 5 GB dringend). Der Android-Ordner (2,7 GB) lag außerhalb von Git und ist weg.
- Gemessene Kosten: Ein neues Wort braucht rund 4 KB im Katalog und rund 39 KB an Ton, ein neuer Dialog rund 44 KB im Katalog und rund 537 KB an Ton.
  Lernsprachen kosten Ton, App-Sprachen nur Text (rund 2,6 MB je App-Sprache bei heutigem Umfang).

## 8. Zeitplan (Schätzung)

| Woche | Was |
|---|---|
| 0 (jetzt) | 1.2.0 liegt bei Apple. Nichts ändern. |
| 1 | Dieses Dokument beschließen. Pilot-Gruppe anfragen. Technikpunkte aus Tor 2 beginnen. |
| 2–6 | Pilot läuft, Technikpunkte abschließen. |
| 7 | Auswertung und Entscheidung nach Abschnitt 5. |
| danach | Version mit den Anpassungen aus dem Pilot und der Beschriftung, dann Wartungsmodus. |

Der aktive Aufwand des Entwicklers liegt bei wenigen Tagen. Die meiste Zeit vergeht mit Warten auf den Pilot.

## 9. Offene Annahmen

- Es gibt keine Nutzungsdaten: unbekannt, ob und wie lange Menschen die App nutzen.
- Die Schwelle „6 von 10 Nutzern in Woche 4“ ist ein Vorschlag.
- Die Forschung wurde über Kurzfassungen gelesen, nicht über Volltexte. Die Effektstärken der App-Studien (um 1) sind kein Versprechen: Solche Studien
  haben oft schwache Vergleichsgruppen und kurze Tests.
- Minuten je Kapitelschritt stammen aus `src/lib/today-plan.ts` und sind geschätzt, nicht gemessen.

## 10. Quellen

- van Zeeland & Schmitt (2013): [Lexical Coverage in L1 and L2 Listening Comprehension](https://consensus.app/papers/details/b92ef5b56a6b55629d1381a96ba821f7/?utm_source=claude_code), Applied Linguistics.
- Zhou u. a. (2025): [A meta-analysis on mobile-assisted vocabulary learning](https://consensus.app/papers/details/40f5db725dbf51749f54cde50fa54c58/?utm_source=claude_code), ReCALL.
- Liu u. a. (2025): [Do mobile games improve language learning? A meta-analysis](https://consensus.app/papers/details/ff19e27292465c6fb99a51421325fbae/?utm_source=claude_code), Computer Assisted Language Learning.
- Li (2024): [Effects of mobile-assisted language learning on speaking skill development](https://consensus.app/papers/details/e65d42f704aa5e26845504f62b2b63be/?utm_source=claude_code), Language Learning & Technology.
- Nakanishi (2015): [A meta-analysis of extensive reading research](https://consensus.app/papers/details/9076e79f88295a089e1ab4c1996df078/?utm_source=claude_code), TESOL Quarterly.
- Sangers u. a. (2025): [Learning a Language Through Reading: A Meta-analysis](https://consensus.app/papers/details/1f0a4274732c52ba90e276d48f92eda0/?utm_source=claude_code), Educational Psychology Review.
- Gesa (2026): [EFL Learners' Receptive Vocabulary Size and the CEFR](https://consensus.app/papers/details/e0698207b7ac5a00af7b28397a214aeb/?utm_source=claude_code), International Journal of Applied Linguistics.
- Luo (2023): [The Effectiveness of Gamified Tools for Foreign Language Learning](https://consensus.app/papers/details/3afa26d335c851ea95bb7786e9fb1e60/?utm_source=claude_code), Behavioral Sciences.
