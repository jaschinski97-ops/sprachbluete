# Forschung und App: Was die Sprachforschung sagt und was davon in Sprachblüte steckt

Stand: 09.11.2026, Branch `feature/lernsprachen-pt-it-zh`, HEAD `247112cf6` (Version 1.2.0 ist bei Apple eingereicht).
Geprüft wurde nur durch Lesen von Code, Katalog und Git-Log. Es wurde nichts geändert.

Zweck: Eine verständliche Übersicht für den Entwickler. Welche Befunde der Zweitspracherwerbsforschung und
der Lernpsychologie gibt es, was davon ist in der App, und lag die Verbesserung vom 08./09.11. vor allem an
der Führung statt an neuen Daten?

## 1. Befund, App, Art, Ort

Spalte „Art“: **Daten** (Inhalt: Wörter, Dialoge, Clips, Bilder), **Logik** (wie die App auswählt, abfragt und
plant), **Führung** (wie die App den Weg zeigt: Startseite, Kapitel, Fortschritt).

| Befund (einfach erklärt, Quelle) | In der App? | Art | Wo |
|---|---|---|---|
| **Verteiltes Wiederholen**: Wer in wachsenden Abständen wiederholt, behält länger als bei Pauken am Stück (Cepeda u. a. 2006). | ja | Logik | FSRS in `src/lib/fsrs/fsrs.ts` (seit 30.08., Ziel 90 %). Neu: Kapitel-Nachtest nach 21/60/120/240 Tagen in `src/lib/chapter-recheck.ts`. Die FSRS-Gewichte sind laut Kommentar nur eine „Näherung“. |
| **Testeffekt**: Abrufen aus dem Gedächtnis lehrt mehr als noch einmal lesen (Roediger & Karpicke 2006). | ja | Logik | Karten, `src/components/writing-runner.tsx`, Diktat, Wortliste. Neu: 2 Schreibfragen im Kapitel-Check (`src/lib/chapter-check.ts`). Auswahlfragen prüfen nur Wiedererkennen. |
| **Häufigste Wörter zuerst**: Die ~2.000 häufigsten Wörter bringen am meisten (Nation). | ja | Daten | `content-plan/begriffe.json`, Katalog `src/content/catalog.json`. Gemessen Thai: 1.195 / 600 / 200 (Anfänger / Fortgeschritten / Profi). Seit 24.10. neu aufgebaut. |
| **Erst Bedeutung, dann Form**: Ausdrückliche Grammatik wirkt, wenn man vorher Sinn erlebt und danach übt (Long, Focus on Form; Norris & Ortega 2000). | ja | Logik + Führung | `src/lib/chapter-flow.ts`: Dialog → Lesetexte → Karten → Regel → Anwenden → Check. Reihenfolge seit 18.10. Neu: Phasen mit „Warum“ und „Alle Regeln“ (`src/lib/grammar-overview.ts`). |
| **Feste Wendungen (Chunks)**: Ganze Wendungen lernen sich leichter als Einzelwörter. | teilweise | Daten | Keine eigene Wortart „Wendung“ im Katalog. Wendungen stecken in 450 Dialogen und 17.474 Beispielsatz-Clips (`src/data/sentence-tasks.ts`, Übung `sentenceRepeat`). |
| **Bild plus Wort** (Paivio): Zwei Kanäle merken sich besser. | ja, nur für Konkretes | Daten | 616 Bilder für alle 616 konkreten Begriffe von 2.000 (`src/lib/images/concept-images.ts`, `src/components/flashcard.tsx`). Dazu 40.038 Hörclips. Abstrakte Begriffe haben kein Bild. |
| **Shadowing mit Tonkurve**: Nachsprechen mit sichtbarer Tonhöhe hilft bei Tonsprachen. | ja | Logik | `src/components/aufnahme-vergleich.tsx` (29.10.), `src/lib/speaking/analysis.ts`, Vorbild-Kurven in `assets/kurven/`. Sprechübung seit 03.09. |
| **Gemischt, kurz, „erwünschte Schwierigkeit“** (Bjork): Abwechslung und etwas Anstrengung festigen. | ja | Logik | `src/lib/today-round.ts` (13.09., ca. 10 Min, Schwächen zuerst), `src/lib/practice-selection.ts` (22.10., Wackliges zuerst, höchstens 20 % neu). Runden: Kapitel 20 Wörter, Übungen 8–10 Aufgaben. |
| **Kapitel 0 zuerst**: Schrift, Töne und Zahlen vor dem ersten Dialog. | ja | Daten (+ Führung) | `src/lib/foundations.ts` (18.10.) und die festen Daten `numbers.ts`, `latin-alphabet.ts`, `thai-script.ts`, `chinese-tones.ts`, `japanese-kana.ts`. `nextChapterId` stellt Kapitel 0 vor alles. |
| **Kann-Sätze und sichtbarer Fortschritt** (GER-Idee): Ziele als „Ich kann …“ motivieren. | ja, neu | Führung | `src/lib/can-do.ts` (31 Aussagen), `src/components/chapter-cycle.tsx`, `src/app/progress.tsx` („Was du kannst“ vorn), `src/lib/today-plan.ts`, `src/hooks/use-next-step.ts`. Einschränkung: „Kann“ heißt „Kapitel bestanden“, nicht „Fähigkeit gemessen“. |
| **Input, Output, gezieltes Üben** (Nation, vier Stränge): Alle drei braucht ein Kurs. | ja | Daten + Logik | Input: Dialoge, Lesetexte, Clips. Output: Schreiben, Satz bilden, Rollenspiel. Gezielt: Karten, Grammatik. Alles älter als 08.11. |
| **Flüssigkeitstraining** (Nation, vierter Strang): Bekanntes schneller abrufen. | teilweise, neu | Logik | `src/lib/tempo-round.ts`: 60 s, zwei Bedeutungen zur Wahl, nur sichere Wörter. Kein Hör- oder Sprechtempo. |

Zum Lernweg-Stand in der Sicherung: Er ist mitgesichert. `LEARNING_PATH_PREFIXES` in `src/lib/backup.ts:97`
enthält `learning-chapter:`, `learning-chapter-steps:`, `learning-chapter-check:`, `learning-stage:`,
`tempo-best:` und `advanced-lesson:`. Das deckt alle Schlüssel, die der neue Code schreibt. Außerhalb der Sicherung
bleiben nur Geräte- und Studio-Einstellungen. Täglich automatisch: `src/lib/local-backup.ts`.

## 2. Lag es hauptsächlich an der Führung?

Größtenteils ja, aber nicht nur. Wortschatz, Dialoge, Clips, FSRS, Shadowing, Bilder und Kapitel 0 gab es schon.
Die Commits vom 08./09.11. (`e6dc1ad52` bis `8c7222d25`) bringen vor allem Führung und Darstellung, dazu ein
echtes Stück neue Lernlogik, aber keinen neuen Lernstoff.

Grobe Gewichtung, gemessen an eingefügten Codezeilen ohne Übersetzungen und Tests (3.759 Zeilen). Zeilen sind nicht
gleich Wirkung; die Zahlen sind nur ein Anhaltspunkt.

| Art | Anteil | Was |
|---|---|---|
| Führung / Darstellung | ca. 45 % | Heute-Seite, nächster Schritt, Phasen, Kapitel-Zyklus, Kann-Liste vorn, ehrliche Fälligkeitszahlen |
| Lernlogik | ca. 40 % | Kapitel-Check mit Schreibfragen, Nachtest, Tempo-Runde, Stände „geschafft/sitzt“, Regelübersicht, Sicherung des Lernwegs (davon ca. 290 Zeilen Sicherung) |
| Von Hand gepflegte Daten | ca. 12 % | `src/data/grammar-themes.ts`: 958 Dialog-Hinweise den 11 Regel-Themen zugeordnet |
| Neuer Lernstoff | 0 % | keine neuen Wörter, Dialoge, Clips oder Bilder in diesen Commits |

Dazu kommen rund 1.900 Zeilen Übersetzungen der neuen Texte in 12 App-Sprachen.

Vier Punkte, die „nur Führung“ zu knapp machen:

1. **Der Stoff war da, die neun Sprachen nicht.** Französisch, Portugiesisch, Italienisch, Chinesisch und Japanisch
   kamen erst zwischen 04. und 09.11. dazu. Das ist Breite (neun statt vier Lernsprachen), kein neuer Lernmechanismus.
2. **Vorher war „Kapitel abgeschlossen“ nur ein Knopf**, den man jederzeit drücken konnte (Commit-Text von
   `e6dc1ad52`). Es gab keine Abfrage am Kapitelende und keinen Nachtest nach Wochen. Diese größte Forschungslücke
   wurde mit Lernlogik geschlossen, nicht mit Führung.
3. **Die neue Logik war bis 09.11. unsichtbar.** Der Commit `8c7222d25` sagt selbst, die Bildschirme sahen vorher
   gleich aus. Deshalb wirkt es nach „nur Führung“: Führung ist der sichtbare Teil.
4. **Ob es den Lernenden hilft, ist nicht gemessen.** Es gibt keine Telemetrie und keinen Test mit echten Lernenden.

FSRS und Übungsauswahl blieben in diesen Commits unberührt: letzter Commit im Ordner `src/lib/fsrs` am 24.10.2026,
`src/lib/practice-selection.ts` am 22.10.2026.

## 3. Lücken, die laut Forschung bleiben (nach Nutzen)

1. **Test mit echten Lernenden.** Ohne ihn lässt sich nichts davon beurteilen. Ein Test mit 5–10 Leuten und kurzem
   Tagebuch reicht für den Anfang. Die App ist offline, jede Messung müsste freiwillig und lokal sein.
2. **Mehr verständlicher Input über A2 hinaus.** Es gibt nur eine B1-Einheit je Sprache (9 Einheiten in
   `src/data/advanced-lessons.ts`), und die ~1.950 Wörter entsprechen etwa A2. Für B1 braucht es laut Milton
   ~2.750–3.250 Wortfamilien. B1/B2-Inhalte starten erst auf Befehl des Nutzers.
3. **Mehrere Stimmen.** Alle 40.038 Clips haben die Stimme Kore, in Dialogen sprechen beide Rollen gleich
   (Logan, Lively & Pisoni 1991: mehrere Sprecher helfen beim Verstehen). `src/data/tts-voices.ts` kennt Charon als
   männliche Vorzugsstimme. Neue Clips wären ein bezahlter Lauf, den der Nutzer selbst startet.
4. **Echtes Sprechen und Interaktion** (Interaktionshypothese, Long). Das Rollenspiel ist ein Skript
   (`src/components/roleplay-runner.tsx`): Die App spricht die Gegenrolle aus dem Katalog. Das lässt sich offline
   kaum lösen und wäre eine Produktentscheidung.
5. **Chunks als eigener Begriff.** Wendungen in den Dialogen markieren. Mittlerer Nutzen, überschaubarer Aufwand.
6. **Flüssigkeit breiter.** Die Tempo-Runde übt nur Wortbedeutungen; Hör- oder Sprechtempo fehlt.
7. **Nachtest und FSRS.**
   - Der Check ist eine Stichprobe: 3 Wort-, 2 Schreib- und 3 Satzfragen aus rund 20 Wörtern, bestanden bei 80 %
     (7 von 8). „Sitzt“ heißt: diese Stichprobe saß.
   - Wortantworten gehen nur ins Übungsgedächtnis, nie in FSRS. Ein durchgefallener Nachtest schiebt die falschen
     Wörter in freien Übungen nach vorn, plant aber keine Karten neu.
   - Die FSRS-Gewichte sind laut Kommentar in `fsrs.ts` nicht gegen die offizielle Veröffentlichung abgeglichen und
     nicht an eigenen Lerndaten optimiert.
   - FSRS und Lernplanung sind geschützter Bereich (`docs/geschuetzte-bereiche.md`): Ein Eingriff braucht die
     ausdrückliche Freigabe des Nutzers.

## 4. Gemessene Zahlen

Quelle: `src/content/catalog.json` (95.385.177 Byte), gezählt am 09.11.2026.

- 17.533 Wörter, 450 Dialoge, 40.038 Hörclips, 616 Bilder.
- Wörter je Lernsprache (Anfänger / Fortgeschritten / Profi):

  | Sprache | Anfänger | Fortgeschritten | Profi |
  |---|---|---|---|
  | th | 1.195 | 600 | 200 |
  | en | 1.192 | 584 | 197 |
  | es | 1.162 | 584 | 188 |
  | de | 1.168 | 593 | 197 |
  | fr | 1.155 | 577 | 188 |
  | pt | 1.159 | 575 | 190 |
  | it | 1.154 | 586 | 192 |
  | zh | 1.176 | 583 | 187 |
  | ja | 1.169 | 586 | 196 |

- Stimme: alle 40.038 Clips „Kore“ (17.530 Wörter, 17.474 Beispielsätze, 5.034 Dialogzeilen).
- Bilder: 616 für 616 konkrete Begriffe von 2.000. Abstrakte Begriffe haben keins.
- Wortarten: Nomen, Verb, Adjektiv, Adverb, Präposition, Pronomen, Interjektion, Konjunktion, Zahlwort, Partikel.
  Keine eigene Art „Wendung“.
- Kann-Liste: 31 Aussagen (`CAN_DO_KEYS` in `src/lib/can-do.ts`).

## 5. Quellen der Befunde

Die Quellen stammen aus dem Brainstorm und sind hier nur namentlich genannt, nicht neu geprüft: Cepeda u. a. 2006
(Verteilung von Wiederholungen), Roediger & Karpicke 2006 (Testeffekt), Nation (Häufigkeitslisten, vier Stränge),
Long (Focus on Form, Interaktionshypothese), Norris & Ortega 2000 (Wirkung ausdrücklicher Grammatik), Paivio
(Dual Coding), Bjork (erwünschte Schwierigkeiten), Logan, Lively & Pisoni 1991 (mehrere Sprecher), Milton
(Wortzahl für B1).
