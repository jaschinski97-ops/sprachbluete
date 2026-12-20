# Changelog

## 1.2.1 — 20.12.2026 (Lernführung, Feedback, Lesehilfe-Schalter, FSRS-Lapse-Deckel und Live-RSI)

- **Paket (a) — Lernführung, Heutige Runde & Texte:**
  - `src/app/index.tsx`: Sprachwähler schließt nach `chooseGoal` auch während kurzem `profile.review === null`; nach Abschluss aller Kapitel führt der Hauptknopf auf `mode=heute` statt `mode=path`.
  - `src/app/review.tsx` & `src/lib/chapter-flow.ts`: `kapitelCheck` wird nicht mehr beim Öffnen, Abbruch oder Durchfallen abgehakt, sondern erst bei bestandenem Check (`first`/`recheck`); `nextOpenStep` hält den Check bei `!finished` offen (auch für Altbestände); `CardSession.onWrite` behält `chapter: practiceChapter`.
  - `src/app/progress.tsx`: Sprachübergreifende Kennzahlen (Serie/Verlauf) mit `progress.allLanguagesNote` gekennzeichnet.
  - `src/lib/learning-path.ts`: `REGEL_UEBUNGEN` um `liangci`, `josushi`, `partizip`, `praesensEndung`, `genre`, `genero`, `articolo` ergänzt; deutsches Perfekt/Partizip II auf `verbForms` vor `irregularPast` abgebildet.
  - `src/lib/today-round.ts` & `src/components/today-round-runner.tsx`: `buildTodayRound` zieht nur echte `reviewDue`-Karten (`state !== 'new'`, 0 stille neue Karten); `schwaecheAusLog` nutzt `byDirectionDrill` je Richtung; `KartenSegment` reiht mit `1` bewertete Karten einmalig am Segmentende wieder ein; Rundenende zeigt `round.summaryResult` sowie offenen Backlog (`round.backlogRemaining` + `round.backlogContinue`). `src/lib/learning-stage-pools.test.ts` auf das neue Soll-Verhalten angepasst.
  - `src/lib/speaking/recognition.ts` & `src/components/aufnahme-vergleich.tsx`: `bereitschaft(language)` wird vor `requestPermissionsAsync()` geprüft; auf iOS zeigt fehlende Offline-Sprache `recognition.iosOfflineExplain`.
  - `src/lib/i18n/dictionaries/*.ts` (12/12): `intro.{welcomeBody,pathBody,shortBody}` an die echten UI-Beschriftungen angeglichen; 15 neue Keys (`round.*`, `recognition.iosOfflineExplain`, `progress.allLanguagesNote`, `writing.mistakeAccent{Generic,Fr,Pt,It}`, `chapterCheck.{yourAnswer,recheckFocus}`, `readingAid.{title,summary,show,hide}`) mit vollständiger Platzhalter-Parität ergänzt.
- **Paket (b) — Feedback, Lesehilfe-Schalter, Lernlogik & Tests:**
  - `src/lib/reading-aid.ts`, `src/app/_layout.tsx`, `src/components/settings-sections.tsx`: Globaler Lesehilfe-Schalter (`meta`-Key `'reading-aid'`, Default `true`) beim Start geladen und in den Einstellungen (`AppearanceSection`) sowie direkt in `flashcard.tsx`, `term-word.tsx`, `reading-texts-runner.tsx` und `chapter-check-runner.tsx` für `zeigtUmschrift`-Sprachen (`th`/`zh`/`ja`) eingebunden.
  - `src/components/term-word.tsx` & `src/components/flashcard.tsx`: Japanisch rendert Kana und Romaji vertikal in zwei Zeilen (`readingOf` unverändert).
  - `src/lib/tempo-round.ts`: Optionales `now` ergänzt; nur wirklich sichere Wörter (`retrievability >= 0.7`, keine `learning`- oder schwachen `passedChapterWords`).
  - `src/lib/chapter-check.ts` & `src/components/chapter-check-runner.tsx`: Die 2 freien Schreibfragen melden an FSRS (`3` richtig / `1` falsch, nie `4`; MC/Sätze getrennt); Fehlerliste zeigt Lösung inkl. optionaler Umschrift und `chapterCheck.yourAnswer`; durchgefallener Nachtest hebt Wörter unter `chapterCheck.recheckFocus` hervor.
  - `src/components/chapter-grammar-runner.tsx` & `src/components/drill-runner.tsx`: `stage` und `onlyVocabIds` mit Kaskaden-Fallback (`onlyVocabIds + stage` → `stage` → ungefiltert bei `< 4` Fragen) durchgereicht.
  - `src/lib/writing/compare.ts`, `src/components/writing-runner.tsx`, `src/lib/languages/definitions.ts`, `src/lib/reading-texts.ts`, `src/lib/production/production.test.ts`: Sprachspezifische Akzent-Beispiele (`es`/`fr`/`pt`/`it`/generic) und Akzent-Hinweis auch für `fr`/`pt`/`it`; `ja.nearMiss = 'different'`; `Intl.Segmenter(sprache)` je Sprache statt hart `'th'`; Regressionstest bestätigt, dass `production/compare.ts` `ohneAbstand` auf `ohneWortabstand(language)` begrenzt.
  - `src/components/{word-list,dictation,production,roleplay,reading-texts}-runner.tsx`: `verdict.message` + richtiger Artikel und semantische Farben (`theme.success`/`theme.error`) in Wortliste/Schreiben; `task.roman`-Guard im Diktat; `LanguagePalette` + iOS-Offline-Hinweis in Produktion und Rollenspiel (Produktion zusätzlich eigene Eingabe + Diff); Belegzeile und Übersetzung nach Lesetext-Antwort.
  - Expo-Router-Fix: `src/app/index.test.tsx` nach `src/components/dashboard-screen.test.tsx` verschoben und gelöscht, inkl. Guard-Test gegen `*.test.*` / `*.spec.*` unter `src/app/`.
- **Live-RSI-Nachbesserungen (20.12.2026):**
  - Web-Audio & Medien: `npm run web:content` ausgeführt (`40.654` Dateien nach `public/content/` gespiegelt), `package.json`-Script `web` um `npm run web:content` erweitert; `src/lib/audio.ts` fängt asynchrone `player.play()`-Rejections ab.
  - `src/components/today-round-runner.tsx`: `LanguagePalette`-Umschalter, farbiger Wort-/Zeichen-Diff, `score.message` und `useReadingAid()` im `DiktatSegment` ergänzt (`useReadingAid()` auch in `SatzSegment`/`ShadowingSegment`).
  - `src/components/production-runner.tsx` & `src/components/roleplay-runner.tsx`: Doppelte `subtitle`-Musterlösung bei Diff/Akzent-Hinweis entfernt; `Gut / Schwer / Nochmal` als AA-gestylte Farb-Pills; `showBack`-Prop verhindert doppelte `Zurück`-Knöpfe in `review.tsx`.
  - UI-Politur & Sprach-Sync: `← Heute` einzeilig (`src/app/review.tsx`); `showBack={false}` / `Andere Szene` in `src/components/reading-texts-runner.tsx`; deckende Fläche für `LearningStagePicker`; dezente Kanten für inaktive Chips in `settings-sections.tsx`; sanftere Zweigenden in `sakura-scenes.tsx`; Sprachwechsel in `Lernen` synchronisiert über `subscribeProfile` + `setReviewSpot` sofort auf `Heute` (`src/lib/profile.ts`, `src/hooks/use-learner-language.ts`, `src/app/index.tsx`).
  - Wortlisten-Disambiguierung (`src/lib/word-list.ts`, `src/components/word-list-runner.tsx`): Bei identischer Bedeutung innerhalb einer 20er-Liste (z. B. `elle` und `ils` → „sie“) werden unterschiedliche Beispielsätze/Hinweise als `meaningHint` eingeblendet.
- **Geschützter Bereich (mit ausdrücklicher Nutzerfreigabe, Schutzstand aktualisiert):**
  - `src/lib/fsrs/fsrs.ts` (`+2/-1` Zeilen, einzige geänderte geschützte Datei): Lapse-Deckel `stability = Math.min(lapseStability, card.stability!)` bei `rating === 1` inkl. Regressionstest in `src/lib/fsrs/fsrs.test.ts` (`S = 0.4, t = 14 d` steigt nicht mehr). `scripts/schutz-stand.json` ausschließlich für `src/lib/fsrs/fsrs.ts` aktualisiert.
- **Verifikation:**
  - `node scripts/schutz.cjs pruefe` (vor Freigabe): nur `src/lib/fsrs/fsrs.ts` abweichend; nach `node scripts/schutz.cjs freigeben src/lib/fsrs/fsrs.ts`: Exit 0 (43/43 geschützte Dateien unverändert).
  - `npx tsc --noEmit`: Exit 0 (0 Fehler).
  - `npm run lint`: Exit 0 (0 Errors, 159 Warnings).
  - `node scripts/patch-expo-speech-recognition.cjs --check`: Exit 0 (2 Dateien OK).
  - `npm run content:tone-tool`: Exit 0.
  - `npm run content:integrity`: Exit 0 (`entries: 58637`, `missing: { audio: 3578, images: 0 }`, `errors: []`).
  - `$env:NODE_OPTIONS="--max-old-space-size=6144"; npx jest --maxWorkers=4`: Exit 0 (172/172 Suites, 2170/2170 Tests).
  - `npm run test:scripts`: Exit 0 (167 pass, 0 fail, 1 skipped; `scripts/schutz.test.cjs` 2/2 pass).

## 20.12.2026 (Großes Bug-Audit: ungeschützte und geschützte Bereiche behoben)

- **Ungeschützte Bereiche:**
  - Datenschutz-Patch iOS für `expo-speech-recognition` (On-Device-Erzwingung) inkl. `scripts/patch-expo-speech-recognition.cjs`, `postinstall`, Expo-Plugin (`scripts/with-on-device-speech.cjs`) und Prüfung in `scripts/content/eas-gate.cjs`.
  - Audio, Speaking und Mikrofon-Hooks (`audio-mode.ts`, `audio.ts`, `use-microphone-capture.{ts,web.ts}`, `recognition.ts`, `wiedergabe.ts`, `woerter-pruefen.ts`, `word-session.ts`).
  - Lernlogik, NFC-Normalisierung, Drills, Lesetexte, Wortliste und Kapitelweg (`chapter-check.ts`, `chapter-flow.ts`, `learning-path.ts`, `reading-texts.ts`, `word-list.ts`, `dictation/scoring.ts`, `drills/*`, `production/*`, `writing/compare.ts`, `languages/goals.ts`).
  - Screens, Navigation, Splash, Runner-Races, Kontrast und 50 Dialoge (`src/app/{index,review}.tsx`, Runner-Komponenten, `conversation/generator.ts`, `use-learner-language.ts`, `animated-icon.tsx`, `vocab-image.tsx`, `settings-sections.tsx`).
  - ESLint repositoryweit von 40 auf 0 Errors bereinigt (`eslint.config.js` und betroffene Module/Tests).
  - Paket-Staging, Cache, Blobs, Web-Sync und Bundled-Katalog (`packs/{downloader,loader,state,zip-extractor}.ts`, `blobs/backend.web.ts`, `scripts/sync-web-content.cjs`, `content/bundled.ts`).
  - Studio, Client, Hash, JSON-Parser und Runtime-Lookups (`src/dev/*`, `clips/lookup.ts`, `content/{ki-json,kreuzpruefung,tone-calibration}.ts`, `generation/tageslimit.ts`, `images/{concept-images,reviewed-assets}.ts`, `providers/text.ts`).
  - Werkzeuge & Konfiguration: `scripts/content/check.cjs` (O(N) & `decodeAudio`), `scripts/tone-analysis.js`, `app.json` (12/12 iOS-Locales, `recordAudioAndroid` entfernt), `content-plan/romanische-woerter.cjs`, `scripts/release-pipeline.cjs`, `scripts/content/studio.cjs`, `scripts/content/start-local-text.ps1`, `scripts/content/verify-production.cjs`, `scripts/content/tone-eval.cjs`.
- **Geschützte Bereiche (mit ausdrücklicher Nutzerfreigabe, Schutzstand neu eingetragen):**
  - Speicherung der Lernstände (`src/lib/storage/{index,backend,backend.web,document-persistence.web}.ts`, `src/lib/backup.ts`, `src/lib/local-backup.ts`; ergänzend `src/lib/repository.ts`): scoped `txStore` ohne Transaktions-Bypass (SQLite + Web) und Serialisierung aller Store-Methoden, Snapshot-Lock in `buildBackupDocument`, serielle Sicherungs-/Restore-Sperre, `onversionchange`-Reopen in IndexedDB, `.tmp` + `move({ overwrite: true })` in `local-backup.ts`, UTF-8-Größenlimit, atomares Profil-Write und `targetLanguageOf`-Prüfung.
  - Katalog je Lernsprache (`src/lib/content/catalog-languages.ts`): Generationszähler gegen veraltete Ladevorgänge sowie begrenzte Konvergenzschleife in `setCatalogUiLanguage`, sodass auch parallel gestartete oder verdrängte Sprachen atomar die neue App-Sprache erhalten.
  - Sprachpakete (`src/lib/packs/{store,manifest,config}.ts`; ergänzend `src/lib/packs/downloader.ts`): atomares Ersetzen per `.tmp` + `File.move({ overwrite: true })`, verschärfte `isSafeManifestPath`-Segmentprüfung, Release-Pagination (`?per_page=100`, max. 10 Seiten, Abort-Prüfung, Dedup) und Typ-Guard für `index.json`.
  - Inhalts-Pipeline (`scripts/content/automatic-delivery.cjs`, `scripts/content/pipeline.cjs`, `src/lib/content/vocab-schema.ts`; ergänzend `scripts/content/studio.cjs`): Quarantäne fehlerhafter Legacy-Checkpoints und erreichbares Studio mit `recoveryError`, Objekt-/Array-Guards für Extras und Ablehnung unvollständiger Beispielsätze, `run.situations` im Live-Kontext sowie ehrliche Budgetmeldung mit Cleanup verwaister Work-Assets, O(N)-Aufbau statt O(N²)-Filterung.
  - Thai-Töne & Umschrift (`src/lib/content/roman-tone.ts`, `src/lib/content/tone-gate.ts`, `src/lib/thai/tone-exceptions.ts`): Fall-insensitiver `VOKALZEICHEN`-Regex, `normalizeClipText` im `vocab`-Zweig des Ton-Gates, Kommentar `AGENTS.md` → `GEMINI.md` plus Regressionstests. `content:tone-eval` (`_Local/tone-corpus/`, 3966/3967 Clips, gegenüber Baseline 100 % unverändert): echte Soll-Töne bestanden 37,6 %, verworfen 0,1 % (4 Clips), ungeprüft 62,3 %; falsche Freigaben Kontur-Negativproben 2,3 % (n=20268; verworfen 16,7 %), genau eine Silbe falsch 4,0 % (n=3966), Signal umgedreht 4,1 % (n=2698), eingeebnet 0,0 % (n=2698), Register-Negativproben 13,2 % (n=4617).
- **Bewusst offen (Architektur/Extern):** `src/content/catalog.json` (~91 / 100 MiB GitHub-Limit), `store.config.json` (4/12 Locales), `docs/geschuetzte-bereiche.md:119`, Upstream-Plugin-Version `56.0.1`.
- **Aufräumrunde & Doku:** Altskripte und Archiv-Docs entfernt, `AGENTS.md` → `GEMINI.md`, `README.md`, `docs/geschuetzte-bereiche.md` und `GEMINI.md` aktualisiert, temporären Ordner `/measurements/` gelöscht und in `.gitignore` ergänzt, Git-Remote `origin` auf `https://github.com/jaschinski97-ops/sprachbluete.git` umgestellt.
- **Verifikation:**
  - `npx tsc --noEmit`: Exit 0 (0 Fehler).
  - `npm run lint`: Exit 0 (0 Errors, 158 Warnings).
  - `npm run test:scripts`: Exit 0 (167 pass, 0 fail, 1 skipped; `scripts/schutz.test.cjs` 2/2 pass).
  - `node scripts/schutz.cjs pruefe`: Exit 0 (43/43 geschützte Dateien unverändert gegenüber neuem Stand).
  - `node scripts/patch-expo-speech-recognition.cjs --check`: Exit 0 (2 Dateien OK).
  - `npm run content:tone-tool`: Exit 0.
  - `npm run content:integrity`: Exit 0 (`entries: 58637`, `missing: { audio: 3578, images: 0 }`, `errors: []`).
  - `content:tone-eval` (`measurements/tone-eval/{bewertung,nachher}.json`, 3966/3967 Clips, nach Fix byte-identisch): falsche Freigaben Kontur-Negativproben 2,3 % (keine Regression).
  - `$env:NODE_OPTIONS="--max-old-space-size=6144"; npx jest --maxWorkers=6`: Exit 0 (167/167 Suites, 2116/2116 Tests).

## 17.11.2026 (Zwei Fehler beim Zurückholen von Sicherungen)

- Geschützter Bereich „Speicherung der Lernstände“, mit Freigabe des Nutzers geändert (`backend.ts`, `backup.ts`; Schutzstand neu eingetragen).
- iPhone: Das Zurückholen einer Sicherung (automatische Sicherung und Datei-Import) scheiterte immer. `applyBackupToStore` läuft in einer Transaktion, und `putMany` des SQLite-Speichers öffnete darin eine zweite; SQLite lehnt das ab, das Rollback nahm alles zurück. Der Lernstand blieb dabei erhalten. Jetzt merkt sich `SQLiteDataStore`, ob eine Transaktion offen ist, und `putMany` läuft in ihr mit. Neuer Test `storage/backend.test.ts` gegen eine Nachbildung von `expo-sqlite` mit dem Transaktionsverhalten von SQLite (vorher lief kein Test über das native Backend). Am Gerät noch nicht geprüft.
- Alle Plattformen: Sicherungen einer nicht-deutschen App-Sprache wurden als „Lernprofil beschädigt“ abgelehnt, weil die Prüfung für den gemerkten Stand nur Richtungen mit Deutsch zuließ (`en_to_es` fiel durch). Die Prüfung nimmt jetzt jede Lernrichtung, wie das Profil sie speichert.

## 10.11.2026 (Android-Werkzeuge vom Rechner gelöscht)

- Auf Wunsch des Nutzers gelöscht: das Android SDK (`~/Android`, 7,8 GB) und der Emulator samt Werkzeugen (`~/.android`, rund 8,5 GB, darin nur das AVD `ThaiSpeaker_API36`). Vorher geprüft: keine Symlinks, keine Schlüssel oder APKs, kein laufender Emulator- oder Gradle-Prozess.
- Nicht gelöscht: `~/.gradle` (rund 4 GB) und die JDKs 17 und 21 unter `~/.local/jdks`. Sprachblüte braucht sie nicht, aber ein weiteres Gradle-Projekt (Rick-and-Morty-Mod) im Home-Verzeichnis könnte sie nutzen. Die Android-Zeilen in `~/.bashrc` (JAVA_HOME, ANDROID_HOME, PATH) bleiben und zeigen teils ins Leere.

## 09.11.2026 (Android entfernt, Abschlussplan)

- Android ist eingestellt (Nutzerentscheidung 09.11.2026) und wurde aus dem Projekt entfernt:
  - Gelöscht: der Ordner `android/` (2,7 GB, gitignored, von `expo prebuild` erzeugt, enthielt nur den Standard-`debug.keystore`), `measurements/` (19 MB Ausgaben der Emulator-Klick-Tests), `store/google-play/` und `store/screenshots/android/` (Google-Play-Texte, Symbol, Kopfgrafik, Screenshots), `scripts/e2e/` (Klick-Tests), `scripts/measure-android-start.sh`, `docs/klick-tests.md` und die drei `android-icon-*.png`.
  - `app.json`: der `android`-Block ist weg, dafür `"platforms": ["ios", "web"]`, damit `expo export` Android nicht mehr mitbaut. Das Plugin-Feld `recordAudioAndroid` bleibt, weil `microphone-capture.test.ts` es liest.
  - `eas.json`: die `android`-Blöcke der Profile `development`, `preview` und `production` sind weg. Die übrigen Profile sind unverändert.
  - `package.json`: die Skripte `android` und `e2e:android` sind weg.
  - `scripts/logo.cjs` erzeugt keine Android-Icons mehr. `verify-assets.cjs` und `verify-production.cjs` (mit Tests) prüfen nur noch iOS und Web.
  - Doku angepasst: `AGENTS.md`, `README.md`, `store/README.md` (Abschnitt Google Play entfernt), `docs/testflight.md` (Abschnitt Android-Tester entfernt), `docs/ordnerstruktur-einstieg.md`. Ältere Protokolle (`docs/PROGRESS.md`, `docs/release-candidate-2026-09-30.md`, dieser Changelog) bleiben unverändert.
  - Nicht angefasst: Kommentare und `Platform.OS === 'android'`-Zweige in `src/`, darunter geschützte Dateien (`backup.ts`, `storage/backend.ts`, `catalog-loader.ts`), sowie Android-Erwähnungen in `metro-content-assets.cjs` und `app-catalog-files.cjs`. Sie laufen auf iOS und im Web nie.
  - `.gitignore` und `eslint.config.js` ignorieren `android/` weiterhin, falls der Ordner je wieder erzeugt wird.
  - Außerhalb des Projekts liegen noch JDK, Android SDK, Emulator und Gradle-Cache (zusammen rund 21 GB).
- Neue Dokumente: `docs/forschung-und-app.md` (welche Forschungsbefunde in der App stecken, Gewichtung Führung gegen Lernlogik gegen Daten, Lücken, gemessene Zahlen) und `docs/abschluss.md` (Versprechen, Nicht-Ziele, zwei Tore, Wartungsmodus, Parkplatz-Liste). Eine Prüfung durch Muttersprachler ist bewusst nicht Teil des Plans (Nutzerentscheidung).

## 09.11.2026 (Update 1.2.0: alle neun Lernsprachen, neues Aussehen)

- Hörclips komplett: Der Audio-Lauf des Nutzers hat Portugiesisch, Italienisch und Japanisch vertont (Wörter, Beispielsätze, Dialogzeilen) und 6 Thai-Clips nachgeliefert. Insgesamt 12.371 neue Clips, Katalog jetzt 91 MiB.
  - Gemessen: Alle Wörter haben einen Clip, bis auf 3 Thai-Wörter.
  - Bei den Beispielsätzen fehlen je Sprache höchstens 9, dort spricht die Systemstimme.
- Vorbild-Kurven für die Sprechübung neu gerechnet (`assets/kurven/`), jetzt auch für pt, it und ja. Vorher waren diese Dateien leer.
- Sprachpakete gebaut: `pack-fr/pt/it/zh/ja-v1` mit je rund 100 MB und `pack-th-v2` mit 175 MB, das die nachgelieferten Thai-Clips enthält. Wer v1 hat, bekommt in der App „Aktualisieren“ angeboten.
- Store-Build zeigt alle neun Lernsprachen: `EXPO_PUBLIC_LERNSPRACHEN` in `eas.json` steht auf `th,en,es,de,fr,pt,it,zh,ja`. `released.test.ts` prüft beide Profile.
- Version 1.2.0 (`app.json`, `package.json`, `store.config.json`).
- Store-Texte in de/en/es/th:
  - neun Lernsprachen statt vier;
  - zwölf App-Sprachen statt zehn;
  - ein Abschnitt zu Thai-, Chinesisch- und Japanisch-Schrift;
  - neue Schlüsselwörter;
  - „Neu in Version 1.2“.
- Sprachpakete `pack-fr/pt/it/zh/ja-v1` und `pack-th-v2` als GitHub-Releases veröffentlicht.
- iOS 1.2.0 (Build 11) gebaut, hochgeladen und am 09.11.2026 zur App-Prüfung eingereicht. Veröffentlichung automatisch nach Freigabe. Die Store-Bildschirmfotos sind noch die von 1.1.

## 09.11.2026 (Entwürfe A, B und C sichtbar eingebaut)

- Grund: Der geführte Lernweg vom 08.11. war nur in der Funktion da, das Aussehen war das alte. Auf dem Handy sah deshalb alles gleich aus. Hintergründe, Szenen und Animationen bleiben unverändert.
- Startseite „Heute“ (Entwurf A, `src/app/index.tsx`). Der Reiter heißt „Heute“ und hat ein Sonnen-Symbol. Oben steht „Thai · Kapitel n von N“. Die Karte „Deine Runde · ca. N Min“ zeigt bis zu drei Zeilen:
  - Wiederholen, mit der Zahl der Wörter, die man sonst vergisst;
  - einen fälligen Nachtest;
  - „Weiter im Kapitel“ mit Schritt n von 8.

  Darunter kommen der Knopf „Runde starten“, zwei Kacheln „In Folge“ (Tage am Stück, `loadStreak` in `stats.ts`) und „Sicher“ sowie „Frei üben“ mit den fünf Bereichen. Ein Tipp öffnet „Lernen“, klappt den Bereich auf und scrollt hin (Parameter `bereich`). Die Sprachwahl ist eingeklappt („Du lernst … · Sprache wechseln“); beim ersten Start ist sie offen. Die Minuten sind geschätzt, nicht gemessen (`lib/today-plan.ts`), deshalb steht „ca.“ davor. Die Zahlen werden bei jedem Besuch des Reiters neu gelesen.
- Kapitel als Lernzyklus (Entwurf B, `components/chapter-cycle.tsx`). Das Kapitel steht gleich offen da, „Lektion öffnen“ entfällt. Es zeigt das Ziel als Kann-Satz und vier Phasen mit Kreis, Haken, Schrittnamen und Minuten. Die laufende Phase („· jetzt“) ist aufgeklappt, die anderen klappen auf Antippen auf. Der Kapitel-Check steht als gestrichelte Karte mit „8 Aufgaben, schließt das Kapitel ab“ bzw. Nachtest-Stand am Ende, darunter der Grund der laufenden Phase. Kapitel 0 hat dasselbe Aussehen ohne Phasen.
- Fortschritt (Entwurf C, `src/app/progress.tsx`). Zuerst kommt „Was du kannst“: die Kann-Liste je Stufe, darunter Lernweg als Balken je Stufe und Gedächtnis als geteilter Balken (sicher · wackelig · neu). Erst danach folgen „Deine Zahlen“, also Kacheln, Verlauf und Vorschau.
- `NextStep.stageCount` (`chapter-flow.ts`) zählt die Kapitel der Stufe für „Kapitel n von N“.
- Klick-Tests suchen „Frei üben“ statt des alten Lernen-Knopfs und klappen die Sprachliste auf (`scripts/e2e/`). Nicht gelaufen, Android ruht.
- 22 neue und 3 geänderte Texte in allen 12 App-Sprachen. Neuer Test: `today-plan.test.ts`. `learn-path-foundations.test.tsx` klappt jetzt Phasen auf, statt „Lektion öffnen“ zu drücken.
- Jest braucht seit dem großen Katalog mehr Speicher je Worker: `NODE_OPTIONS=--max-old-space-size=6144`, sonst bricht einzelnen Workern der Heap ab.

## 08.11.2026 (Update 1.1.0 vorbereitet, ohne die neuen Lernsprachen)

- Der Store-Build zeigt nur Lernsprachen mit veröffentlichtem Sprachpaket: `EXPO_PUBLIC_LERNSPRACHEN` in `eas.json` (Profile `production` und `rc-ios-packs`, `th,en,es,de`), gelesen in `src/lib/languages/released.ts`. Grund: Der Store-Build bettet keine Medien ein, und für Französisch, Portugiesisch, Italienisch, Chinesisch und Japanisch gibt es noch kein Paket. Ausgeblendet sind sie als Lernziel (`zieleFuerBruecke`), in Einstellungen → Sprachpakete und in „Über die App“ (die Wortzahl dort zählt nur noch die freigegebenen Sprachen, im Store-Build 7.860 statt 17.533). App-Sprachen bleiben sie, der Katalog bleibt unberührt. Ohne die Variable (Entwicklung, Studio, Jest, Profil `testflight`) gibt es alle neun.
- Gemessen: Französisch und Chinesisch sind komplett vertont, Italienisch hat 809 von 1.932 Wortclips, Portugiesisch und Japanisch fast keine. Die Pakete `pack-en/es/de-v1` passen vollständig zum heutigen Katalog, in `pack-th-v1` fehlen 10 später neu erzeugte Thai-Clips (dort spricht die Systemstimme).
- Version 1.1.0 (`app.json`, `package.json`, `store.config.json`), dazu „Neu in dieser Version“ in de/en/es/th (`releaseNotes`, für `eas metadata:push`). Probe-Export für iOS im Paketmodus: Freigabeliste eingesetzt, Bündel 7,5 MB plus 61 MB Kataloge, keine eingebetteten Clips.
- Ablauf und Freigabe weiterer Sprachen in `docs/release-mac.md`. Neuer Test `released.test.ts` (auch: eas.json nennt genau th, en, es, de).

## 08.11.2026 (Sicherung automatisch auf dem Gerät, mit Lernweg)

- Geschützter Bereich „Speicherung der Lernstände“, Freigabe des Nutzers im Chat am 08.11.2026. Grund: Die Sicherung kannte nur Karten, Protokoll, Profil und Übungsgedächtnis. Wer das Gerät wechselte oder neu installierte, verlor abgeschlossene Kapitel und Nachtests. Außerdem ist die Ausgabe einer Datei über das Teilen-Menü auf dem iPhone umständlich.
- Lernweg in der Sicherung (`backup.ts`): alle `meta`-Einträge mit einem Präfix aus `LEARNING_PATH_PREFIXES` (Kapitelabschluss, geöffnete Schritte, Nachtests, gewählte Stufe je Sprache, Tempo-Bestwert, B1-Einheiten). Geräte- und Studio-Einstellungen bleiben draußen. Beim Wiederherstellen wird nur der Lernweg ersetzt; ältere Sicherungen ohne Lernweg lassen ihn stehen. Format-Version bleibt 1 (neues Feld ist optional).
- Speicher-Schnittstelle: `getEntries(collection)` liefert Einträge mit Schlüssel (SQLite, IndexedDB, Speicher-Fake). Bestehende Sammlungen und ihr Format sind unverändert.
- Automatische Sicherung (`lib/local-backup.ts`, `hooks/use-automatic-backup.ts`): 8 s nach dem Start und beim Wechsel in den Hintergrund, höchstens alle 10 Minuten, eine Datei je Tag, die letzten 7 bleiben. Nativ im Ordner `sicherungen` in den Dokumenten der App (kommt mit dem Geräte-Backup auf ein neues iPhone, wird beim Löschen der App mit gelöscht), im Web in einer eigenen IndexedDB-Datenbank. Ein leerer Lernstand oder der Notfall-Speicher wird nie geschrieben. Vor jedem Zurückholen wird der aktuelle Stand als „Stand vor der letzten Wiederherstellung“ abgelegt.
- Einstellungen → Datensicherung: oben „Automatisch auf diesem Gerät“ mit „Zuletzt gesichert“, „Jetzt sichern“ und je Tag „Zurückholen“, ohne Dateiauswahl. Darunter „Als Datei“ nur noch für den Fall, dass die App gelöscht wird. Die Erfolgsmeldung nennt die abgeschlossenen Kapitel.
- Gemessen: Eine Sicherung des Entwickler-Lernstands hat 2,6 MB (15.575 Karten, auch neue Karten jeder geöffneten Richtung).
- 14 neue und 1 geänderter Text in allen 12 App-Sprachen. Neue Tests: `local-backup.test.ts`, Lernweg in `backup.test.ts`.

## 08.11.2026 (Schreibfragen im Check, Nachtest, Tempo-Runde)

- Kapitel-Check mit Schreibfragen (`lib/chapter-check.ts`): jetzt 3 Wörter zum Wählen, 2 Wörter selbst schreiben und 3 Dialogsätze. Geschrieben wird wie in der Schreibübung (Synonyme, Kana-Lesung, Artikel, Sonderzeichenleiste); die Schreibfragen nehmen andere Wörter als die Auswahlfragen und keine Bedeutung, die dort als Lösung stand. Grund: Wiedererkennen ist leichter als selbst Hervorbringen.
- Nachtest (`lib/chapter-recheck.ts`): Ein bestandenes Kapitel kommt nach 21 Tagen noch einmal als Check, danach nach 60, 120 und 240 Tagen. Besteht man ihn, „sitzt“ das Kapitel; fällt man durch, kommt er nach 3 Tagen wieder und „sitzt“ entfällt. Kapitel, die vorher abgeschlossen wurden, haben ihren Nachtest gleich; „ohne Check abschließen“ plant ihn in 21 Tagen. Ein Check bei nicht fälligem Nachtest ist eine Übungsrunde ohne Folgen. Startseite und Ende der Heutigen Runde nennen den fälligen Nachtest nach den Wiederholungen und vor dem nächsten neuen Schritt; Schritt 8 der Lektion zeigt „Nachtest in N Tagen“. Gespeichert unter `learning-chapter-check:<richtung>:<kapitel>` (meta, nur auf dem Gerät), FSRS bleibt unberührt.
- Ehrlichere Stände: Kann-Liste „noch offen → angefangen → geschafft → sitzt“ (sitzt erst mit bestandenem Nachtest in allen Kapiteln), Grammatikregeln „angefangen → bestanden → sitzt“ statt „geübt/abgeschlossen“. Die Überschrift heißt „Deine Ziele“.
- Tempo-Runde (`lib/tempo-round.ts`, `components/tempo-runner.tsx`, Wortschatz-Bereich): eine Minute lang je Wort zwei Bedeutungen, nur sichere Wörter (Karten im Stand „review“/„mastered“ und Wörter bestandener Kapitel), ab 8 Wörtern. Übt Flüssigkeit mit bekanntem Stoff; schreibt weder FSRS noch Übungsgedächtnis, nur den eigenen Bestwert (`tempo-best:<richtung>`).
- 23 neue und 13 geänderte Texte in allen 12 App-Sprachen. Neue Tests: `chapter-recheck.test.ts`, `tempo-round.test.ts`, Schreibfragen und „sitzt“ in `chapter-flow.test.ts`.

## 08.11.2026 (Geführter Lernweg: Heute, Kapitel-Check, Kann-Liste, Regelübersicht)

- Kapitel als Lernkreis (`src/lib/chapter-flow.ts`): Die 8 Schritte stehen in vier Phasen mit kurzer Begründung („Verstehen“ → „Wörter und Regel“ → „Selbst anwenden“ → „Kapitel-Check“). Die Lektion zeigt das Ziel des Kapitels als Kann-Satz und hebt den nächsten offenen Schritt hervor („Als Nächstes“). Hintergründe, Szenen und Animationen bleiben unverändert.
- Kapitel-Check (`lib/chapter-check.ts`, `components/chapter-check-runner.tsx`): 5 Wörter und 3 Dialogsätze des Kapitels als Auswahlfragen, Sätze werden vorgelesen. Ab 80 % richtig ist das Kapitel abgeschlossen, sonst zeigt das Ende die Fehler und bietet einen neuen Versuch. Wortantworten zählen nur fürs Übungsgedächtnis, nie für FSRS. Der Knopf „abgeschlossen“ ist zu einem Textlink „ohne Check abschließen“ geworden; Kapitel 0 behält seinen Knopf.
- Startseite „Heute“: Eine Karte über dem Lernen-Knopf nennt die fälligen Wiederholungen und den nächsten Kapitelschritt. Der Knopf führt erst in die Heutige Runde, wenn Wiederholungen fällig sind, sonst direkt in den nächsten Schritt (`?kapitel=<id>`, `hooks/use-next-step.ts`). Am Ende der Heutigen Runde geht es mit „Weiter im Kapitel“ dort weiter.
- Ehrliche Fälligkeitszahlen: Abzeichen in der Sprachwahl, Startseite und Fortschritt zählen nur noch Wiederholungen (`reviewDue` in `review-session.ts`), keine neuen Karten mehr. Vorher stand überall „20 fällig“, sobald neue Karten bereitlagen. FSRS selbst ist unverändert.
- Fortschritt als Kann-Liste (`lib/can-do.ts`): je Thema und Stufe ein Satz wie „Mich vorstellen und fragen, wie es jemandem geht“, erreicht, wenn alle Kapitel dazu abgeschlossen sind. Dazu zwei Balken: Lernweg (abgeschlossene Kapitel) und Gedächtnis (sichere von begonnenen Wörtern).
- Grammatik-Übersicht „Alle Regeln“ (`lib/grammar-overview.ts`, `components/grammar-overview.tsx`): die 958 Hinweise aus den 450 Dialogen nach 11 Themen (Höflichkeit, Fragen, Verneinung, Verbformen, Nomen/Artikel/Zählwörter, Zahlen/Mengen/Zeit, Präpositionen, Satzbau, Verbinden, Aussprache, Wortwahl), je Regel der Stand (offen/geübt/abgeschlossen) und ein Sprung ins Kapitel. Kein neuer KI-Inhalt: Die Themen sind von Hand zugeordnet (`src/data/grammar-themes.ts`, ein Buchstabe je Regel). Neue Dialoge brauchen dort einen Eintrag, `grammar-overview.test.ts` meldet fehlende.
- Die Grammatik eines Kapitels erkennt jetzt Schritt 4 statt einer festen Übungsliste; damit zählen auch „un oder une?“, „um oder uma?“, „un, uno, una?“, „个, 本 oder 杯?“ und „つ, 本 oder 枚?“.
- 97 neue Texte in allen 12 App-Sprachen.

## 08.11.2026 (Katalog passt zu GitHub)

- `src/content/catalog.json` steht jetzt mit einem Eintrag je Zeile statt eingerückt (geschützte Pipeline, Nutzerfreigabe). Der Inhalt bleibt gleich, die Datei ist ein gutes Viertel kleiner: mit allen japanischen Inhalten 80,5 statt 109,4 MiB. GitHub lehnt Dateien über 100 MiB ab, deshalb ließ sich der Inhalts-Commit nicht pushen. Pipeline und `content-plan/uebersetzungen.cjs` schreiben über `katalogText` (`pipeline.cjs`), Test in `pipeline.test.cjs`. Mit den restlichen rund 16.000 Clips wächst der Katalog auf etwa 94 MiB; für weitere Inhalte muss er aufgeteilt werden.

## 08.11.2026 (Durchsicht)

- Lesetexte schneller: Die Liste aller Lesetexte einer Sprache brauchte mit dem echten Katalog 420–670 ms (Thai, Chinesisch, Japanisch) bzw. 46 ms (Englisch), jetzt rund 30 bzw. 8 ms. Wortformen und Begriffe werden einmal je Wortschatz als Nachschlagetabelle gebaut (`entriesWithForm` in `vocabulary-forms.ts`, `begriffIndex` in `reading-texts.ts`), der längste Treffer wird nur noch zwischen Wortgrenzen gesucht statt über alle Wörter. Aus einem Kapitel heraus wird nur dessen Szene berechnet. Die Zerlegung ist in allen 9 Sprachen über alle Dialogzeilen dieselbe wie vorher (einmal verglichen).
- Doppelte Tabellen zusammengelegt: Übungsnamen und Übungsfragen standen in `drill-runner.tsx` und `today-round-runner.tsx` je zweimal, jetzt `DRILL_KEYS` und `DRILL_PROMPT_KEYS` in `exercise-catalog.ts`. Die Heutige Runde nimmt die Diktat-Aufgabe aus `dictationPromptKey`. Die Sprache der Spracherkennung stand an drei Stellen, jetzt `erkennungsLocale` in `definitions.ts`; der Aufnahmevergleich hörte Englisch dabei als en-GB, Sprechen und Rollenspiel als en-US, jetzt überall en-US. Die Einleitung zu Kapitel 0 je Sprache kommt aus `foundationsIntroKey` (`foundations.ts`).
- Chinesische Oberfläche: Die Erklärung zum stummen ห (Thai-Schrift) nannte die Ausgangsklasse nicht (`{from}` fehlte).
- `dialog-words.ts`: Japanische Zeichen in Kommentaren und Suchmustern stehen lesbar da statt als `\u`-Codes.
- Karteikarte: Die Lesung wird einmal statt dreimal berechnet.
- Japanische Bedeutungen korrigiert (Nutzerfreigabe): 76 Wörter hatten die Bedeutung des englischen Worts desselben Begriffs geerbt, das oft mehr oder anderes meint. Beispiele: 泊まる „übernachten“ statt „bleiben“, 覚える „sich merken“ statt „sich erinnern“, クリーニング店 „Reinigung“ statt „Waschsalon“, 経営する „ein Unternehmen führen“ statt „schaffen“. Dazu Verben, die als Adjektiv dastanden: 疲れる „müde werden“ statt „müde“, 太る „zunehmen“ statt „dick“. Die neuen Bedeutungen in allen App-Sprachen stehen in `content-plan/japanische-bedeutungen.json`; `japanische-woerter.cjs baue` nimmt sie statt der geerbten und meldet unvollständige oder verwaiste Einträge. 落ち込む und そわそわする sind jetzt Verben. Über den Helper geliefert; alle anderen 1.875 Wörter sind unverändert. Für 74 der neuen deutschen Bedeutungen fehlt noch der deutsche Hörclip, der nächste Audio-Lauf erzeugt sie mit (Katalogprüfung: 15.949 statt 15.878 fehlende Clips, keine Fehler).
- Kapitel 0 Japanisch (geschützte Lerndaten, Nutzerfreigabe): 4 Yen heißt „よえん · yo en“ statt „よんえん“, ebenso 14円 „じゅうよえん“; 40円 bleibt „よんじゅうえん“. Quellen in `numbers.ts` (MIT-Japanischkurs, yomikatawa.com, kan-sin.com; „よんえん“ gilt dort als umgangssprachlich geduldet). Die Wiktionary-Zählworttabelle nennt für 円 „よん“, die übrigen Quellen und der Lesungsprüfer des Projekts よえん.

## 07.11.2026 (Japanisch; Italienisch und Japanisch als App-Sprachen)

- Japanisch ist die neunte Lernsprache (Nutzerentscheidung, Branch `feature/lernsprachen-pt-it-zh`). Italienisch und Japanisch sind außerdem App-Sprachen (jetzt 12) und in den Einstellungen wählbar („italiano · Italian“, „日本語 · Japanese“). Neue Wörterbücher `it.ts` und `ja.ts` mit allen Schlüsseln; Sprachnamen in allen 12 Sprachen.
- Bedeutungen und Beispielsätze aller Wörter (alle Lernsprachen) sowie Titel, Szenen, Gesprächszeilen und Hinweise aller 400 Dialoge liegen jetzt auch auf Japanisch und Italienisch vor. Von Claude übersetzt, Werkzeug `content-plan/uebersetzungen.cjs exportiere|pruefe|uebernimm`.
- Japanischer Wortschatz: 1.951 Wörter, von Claude gewählt. Kana-Lesung je Wort und Satz, gegen JMdict/KANJIDIC2 geprüft (`content-plan/japanische-woerter.cjs`). Romaji wird aus der Kana gerechnet, Teile stehen getrennt („shuppatsu suru“, „nodo ga kawaku“, „desu ka“). Begriffe ohne eigenes japanisches Wort bleiben gewollt leer (z. B. „not“, „wish“, „better“).
- Karte und Schreibübung zeigen „Kana · Romaji“ unter Kanji-Wörtern (`readingOf`). Beim Schreiben zählt auch die Kana-Lesung als richtig.
- Kapitel 0 Japanisch (geschützte Lerndaten, Freigabe des Nutzers): Zahlen nach en.wikipedia „Japanese numerals“ (Kanji, Kana, Romaji; 4 = よん, 7 = なな), Preise in Yen, dazu die Kana-Tabelle mit 46 Grundzeichen in Hiragana und Katakana (`src/data/japanese-kana.ts`, fünf Spalten wie in der Gojūon-Tabelle).
- Grammatikübung „つ, 本 oder 枚?“ (`josushi`): Zählwort zu einem Nomen, gefragt mit „zwei“, weil sich dort die Lesung oft ändert (二人 ふたり, 二つ ふたつ). Liste mit Lesungen in `src/data/japanese-counters.ts`.
- B1-Einheit auf Japanisch (Kurswechsel, mit Romaji).
- 50 japanische Dialoge (25/15/10), von Claude geschrieben, Szenen nach Japan verlegt (Tokio, Osaka, Kyoto, Yen), je zwei eigene Hinweise zur japanischen Grammatik, Übersetzungen in allen 12 App-Sprachen. Quelle `_Local/dialoge/ja/quelle/<id>.txt` mit Kana-Lesung je Zug; `baue-dialoge.cjs` rechnet daraus das Romaji, `dialoge.cjs pruefe ja` prüft die Lesungen gegen JMdict und dass das Romaji zur Kana passt. Alle 50 ohne Fehler, höchstens 3 von 20 Zielwörtern fehlen. Hörclips fehlen noch (Systemstimme).
- Romaji: Satzendpartikeln stehen getrennt („desu ka“), nach Satzpunkt groß.
- Wortabgleich der Dialoge: Japanische Verben und い-Adjektive zählen auch gebeugt (食べる → 食べました, 対処する → 対処できて), aber nicht vor einer Partikel oder als Teil eines Kanji-Worts (銀行は ist nicht 行く).
- Studio-Pipeline: Wortfelder `kana`, `exampleKana` und `japaneseNoun` sind erlaubt. Der Dialogzähler kennt Japanisch.
- Medienbudget 1.280 MiB statt 1.024 MiB (geschützte Pipeline, Freigabe des Nutzers).
- Tests auf 9 Lernsprachen und 12 App-Sprachen umgestellt; neue Tests `japanisch.test.ts`, Testwörter `vocabulary-ja.ts`.

## 07.11.2026

- Lesungsprüfer für Japanisch vorbereitet (`content-plan/japanisch-lesung.cjs`), Japanisch selbst ist noch keine Lernsprache. Er prüft Kanji-Lesungen von Wörtern und Sätzen gegen JMdict und KANJIDIC2 (EDRDG, CC BY-SA 4.0, nur lokal unter `_Local/woerterbuch/`). Dazu kommen Lautänderungen (三本 さんぼん, 六本 ろっぽん), eine Zählwort-Tabelle für Zahl und Zählwort, die JMdict fehlen, sowie Namenslesungen vor さん/様. Das Romaji wird aus der Kana-Lesung gerechnet (modifiziertes Hepburn). In einer Probe fand er 8 von 8 erkennbaren falschen Lesungen ohne Fehlalarm bei 94 richtigen Wörtern und Sätzen. Lesungen, die nur im Zusammenhang falsch sind (一日 いちにち statt ついたち), erkennt er nicht. Anleitung in `docs/neue-lernsprache.md`.
- Pinyin-Abgleich mit dem Wörterbuch CC-CEDICT (`content-plan/pinyin-woerterbuch.cjs`, Wörterbuch nur lokal unter `_Local/woerterbuch/`, Lizenz CC BY-SA 4.0). Er prüft je Zeichen, ob Silbe und Ton zu einer Lesung im Wörterbuch passen; 一/不 mit Tonänderung, Erhua und die Nebenlesungen des Wörterbuchs („also pr.“, „colloquial pr.“) sind erlaubt. `chinesische-woerter.cjs baue` und `dialoge.cjs pruefe zh` halten bei Fehlern an; `… katalog` prüft den ganzen Bestand (4.471 Texte). Ergebnis: alle 1.946 Wörter und Beispielsätze passen, in zwei Dialogen stand 好好 als „hǎohāo“ statt hǎohǎo (korrigiert). Drei Stellen bleiben als Verdacht zum Ansehen (很多重东西, 空位 kòngwèi, 嘴上都), alle richtig gelesen.
- Pinyin-Zerlegung: Mitten im Wort beginnt keine Silbe mit a/o/e (dort stünde ein Apostroph). Vorher wurde „kěnéng“ als kěn+éng und „dàngāo“ als dàng+āo zerlegt. Die Silbenzahl stimmte trotzdem, deshalb fiel das erst beim Wörterbuch-Abgleich auf.

- Drei neue Lernsprachen (Nutzerentscheidung, Branch `feature/lernsprachen-pt-it-zh`): Portugiesisch (Brasilien), Italienisch und Chinesisch (Mandarin). Jede hat Kapitel 0, eine B1-Einheit, eine eigene Grammatikübung, rund 1.930 Wörter und 50 Dialoge (25/15/10). Italienisch ist keine App-Sprache: Lernsprachen hängen nicht mehr an der Oberfläche, die Dialogquellen brauchen eine `it`-Zeile je Zug.
- Kapitel 0 (geschützte Lerndaten, Freigabe des Nutzers): Zahlen nach pt.wikipedia „Numerais em língua portuguesa“ (brasilianische Formen dezesseis/dezessete/dezenove), it.wikipedia und en.wikipedia „Chinese numerals“. Preise in Real (R$) bzw. in der Alltagsform 块 (yí kuài, liǎng kuài). ABC nach pt.wikipedia „Alfabeto português“ und it.wikipedia „Alfabeto italiano“ (21 Buchstaben plus fünf Fremdbuchstaben). Chinesisch übt statt des ABC die vier Töne plus den neutralen Ton (`src/data/chinese-tones.ts`, 巴 拔 把 爸 吧, nach en.wikipedia „Standard Chinese phonology“).
- Grammatikübungen: „um oder uma?“ (`genero`), „un, uno, una?“ (`articolo`, abgeleitet vom bestimmten Artikel: lo → uno, l’ bei weiblichen Nomen → un’) und „个, 本 oder 杯?“ (`liangci`). Die Zählwörter stehen mit Pinyin in `src/data/chinese-measure-words.ts` (geschützt), das Wort trägt sie in `chineseNoun.measureWord`. 个 und erlaubte Alternativen werden nie als falsche Antwort angeboten. 一 ändert den Ton vor dem Zählwort (yí gè, yì běn).
- Chinesisch nutzt `script: 'han'`. Alle Schriftfragen laufen über `eigeneSchrift`, `ohneWortabstand`, `zeigtUmschrift` und `passtZurSchrift` in `definitions.ts`. Das Pinyin steht mit Tonzeichen in Wörterbuchform, das Diktat wertet je Zeichen.
- Wortschatz: Portugiesisch 1.924, Italienisch 1.932 und Chinesisch 1.946 Wörter, von Claude gewählt (Bedeutungen und Beispielsätze in allen App-Sprachen aus den anderen Lernsprachen). Wie im Spanischen bleiben Begriffe gewollt leer, wenn dasselbe Wort schon unter einem anderen Begriff steht. Werkzeuge: `content-plan/romanische-woerter.cjs <pt|it> zeige|baue` und `content-plan/chinesische-woerter.cjs zeige|baue`. Das zweite prüft Pinyin-Silben, die Stellung des Tonzeichens und die Silbenzahl gegen die Zeichenzahl (Erhua mitgedacht).
- 150 neue Dialoge (je Sprache 25 Anfänger, 15 Fortgeschritten, 10 Profi), von Claude geschrieben, mit Übersetzungen in allen 10 App-Sprachen und zwei eigenen Hinweisen je Dialog. Ausgangspunkt war jeweils der spanische Dialog mit derselben ID (`content-plan/dialog-vorlage.cjs <sprache>`), die Szenen wurden an Brasilien, Italien und China angepasst. `dialoge.cjs pruefe zh` verlangt, dass das Pinyin jedes Zugs zerlegbar ist und so viele Silben hat wie der Satz Zeichen. Hörclips fehlen noch, bis dahin spricht die Systemstimme.
- Wortabgleich der Dialoge (`dialog-words.ts`): Portugiesische Reflexivverben mit Bindestrich („levantar-se“ trifft „Eu me levanto“) und Adjektive auf -vel/-l mit Plural („vulneráveis“, „rurais“) werden jetzt erkannt.
- Medienbudget 1.024 MiB statt 768 MiB (geschützte Pipeline, Freigabe des Nutzers), damit die Clips der drei Sprachen Platz haben.
- Übersicht: Chinesisch stand nur als „中文“ da, weil die Namenstabelle `LANGUAGE_DISPLAY_NAMES` keine Zeile für zh hatte. Ein Test verlangt jetzt für jede Lernsprache einen Namen in allen 10 App-Sprachen.
- Tests auf acht Lernsprachen umgestellt, Testwörter `src/test-fixtures/vocabulary-{pt,it,zh}.ts`, neue Tests für Chinesisch (`chinesisch.test.ts`, `chinesisch-pinyin.test.cjs`) und `articolo`. Die B1-Absätze dürfen auf Chinesisch halb so viele Zeichen haben. Anleitung `docs/neue-lernsprache.md` ergänzt.
- Studio: Ein aufgebrauchtes Guthaben beim Anbieter (Gemini-Prepay HTTP 402 „Your prepayment credits are depleted … RESOURCE_EXHAUSTED“, OpenAI `insufficient_quota`) stoppt den Lauf jetzt sofort mit der Meldung „Guthaben beim Anbieter aufgebraucht … aufladen, dann neu starten“. Vorher hielt die Drossel es wegen „RESOURCE_EXHAUSTED“ für ein Ratenlimit und wiederholte jeden Eintrag bis zu 8-mal mit wachsenden Pausen, der Lauf wirkte minutenlang hängend (französischer Clip-Lauf nach 2.748 Clips). Drossel geschützt, Freigabe des Nutzers; `istGuthabenLeer` in `drossel.ts`, Stopp und Meldung über `mitTageslimit`.
- Studio-Übersicht: „Dialog-Situationen“ zählt Französisch mit. Die Richtungen kommen jetzt aus den Lernsprachen statt aus einer festen Liste; ein Test meldet, wenn der Zähler eine Lernsprache nicht kennt.
- Französisch komplett vertont (gemini-3.8-flash-tts, Kore): alle 1.920 Wörter, alle 1.903 verschiedenen Beispielsätze (1.907 Wörter mit Satz, vier teilen sich einen) und alle 869 Dialogzeilen, zusammen 4.692 Clips und 101,5 MiB. Vorbild-Kurven für Shadowing neu gerechnet (`assets/kurven/fr.kurven.yml`, 2.772 Kurven).

## 05.11.2026

- 50 französische Dialoge im Katalog (25 Anfänger, 15 Fortgeschritten, 10 Profi, je 11–20 Züge und zwei Korrektur-Hinweise), von Claude geschrieben, mit Lautschrift je Zug und Übersetzungen in allen 10 App-Sprachen (Anrede und Geschlechtsformen je Sprecherin bzw. Sprecher). Jeder Dialog enthält die geplanten Zielwörter seiner Stufe (20, im letzten Profi-Dialog die übrigen 8; am Dialog als `vocabIds`) plus 4 Wörter zum Wiederholen. Die Dialoge sind länger als in den anderen Sprachen (8–14 Züge), weil alle 20 Zielwörter vorkommen. Hörclips fehlen noch, bis dahin spricht die Systemstimme.
- `content-plan/baue-dialoge.cjs`: baut Dialog-JSON aus einer kompakten Textquelle (`_Local/dialoge/<sprache>/quelle/<id>.txt`), `zeige` listet die Zielwörter eines Plans. `plane-dialoge.cjs` nimmt Sprachcodes als Argument, damit ein Lauf für eine neue Sprache die Pläne fertiger Sprachen nicht überschreibt.
- Wortabgleich der Dialoge (`dialog-words.ts`) kennt Französisch: Verbstämme ohne -er/-ir/-re/-oir („je mange“ trifft „manger“), Reflexivverben ohne „se/s’“, Artikel le/les/une/des werden wie el/der/the abgetrennt.

## 04.11.2026

- Französisch als fünfte Lernsprache (Nutzerentscheidung, Branch `feature/lernsprache-fr`): `LANGUAGE_CODES` mit `fr`, Definition in `definitions.ts` (fr-FR, Akzent-Toleranz, Lautschrift je Wort, Merkmal „Stumme Buchstaben“ mit Beleg aus en.wikipedia „French orthography“), Akzentleiste (é è ê ë à â î ï ô û ù ü ç œ), B1-Einheit, Genus über `frenchNoun` (Karte und Wortliste zeigen „le/la/l’“) und neue Grammatikübung „un oder une?“ (`genre`). Texte in allen 10 Wörterbüchern. Dialoge und Clips folgen.
- Kapitel 0 für Französisch (geschützte Lerndaten, Freigabe des Nutzers): Zahlen nach fr.wikipedia „Nombres en français“ (soixante-dix, quatre-vingts, Bindestriche nach 1990: „vingt-et-un“), Preise in Euro, ABC mit Buchstabennamen nach fr.wikipedia „Alphabet du français“ (26 Buchstaben).
- Französischer Wortschatz: 1.920 Wörter im Katalog (Anfänger 1.155, Fortgeschritten 577, Profi 188 von 1.986 Begriffen). Von Claude gewählt und mit Lautschrift, Genus und Plural versehen; Bedeutungen und Beispielsätze kommen aus den anderen Lernsprachen (`content-plan/franzoesisch.cjs`). 66 Begriffe bleiben wie im Spanischen gewollt leer, weil dasselbe Wort schon unter einem anderen Begriff steht (regarder, faire, attendre …). 13 Wörter ohne Beispielsatz.
- Wortprüfung (geschützt, Freigabe des Nutzers): Französische Nomen brauchen Genus und Artikel (`frenchNoun`), außer Nur-Mehrzahl-Wörtern wie „les gens“. Der Artikel muss zum Genus und zum Anlaut passen („l’“ nur vor Vokal, bei h und y beides). Die Pipeline lässt das Feld `frenchNoun` durch.
- Medienbudget 768 MiB statt 512 MiB (geschützte Pipeline, Freigabe des Nutzers): Der Bestand liegt bei 476 MiB, französische Clips bringen rund 100 MiB dazu. Der Store-Build lädt Medien je Sprache als Paket.
- Schreiben: „’“ und „'“ gelten als derselbe Apostroph (Handy- gegen Desktop-Tastatur, wichtig für „aujourd’hui“, „don’t“).
- Französische Testwörter (`src/test-fixtures/vocabulary-fr.ts`); Tests auf fünf Lernsprachen umgestellt. Anleitung `docs/neue-lernsprache.md` um die tatsächlich nötigen Schritte ergänzt.

## 29.10.2026

- Store-Unterlagen für App Store und Google Play (`store/`, Anleitung `store/README.md`): Texte in de/en/es/th in `store.config.json` (für `eas metadata:push`, Kategorie Bildung, Altersfreigabe, Prüfer-Hinweise), je 6 Screenshots Deutsch/Englisch für iPhone 6,9″ und Google Play, Play-Symbol, Play-Kopfgrafik und Play-Texte. Android sperrt ungenutzte Berechtigungen aus Expo-Bausteinen (`blockedPermissions`: Overlay, externer Speicher, Fingerabdruck). Datenschutzseiten (gh-pages) nennen jetzt die kurzzeitig gespeicherte Aufnahme und die Worterkennung auf dem Gerät.
- Shadowing und Satz nachsprechen vergleichen jetzt mit dem Vorbild (vorher nur Dauer und eigene Kurve, Nutzerwunsch): nach der Aufnahme drei Hörknöpfe (Vorbild, Ich, Im Wechsel), beide Melodiekurven übereinander (eigene Kurve per DTW auf die Zeitachse des Vorbilds gelegt), die auffälligste Stelle markiert mit EINEM Tipp (Thai: Silbe mit Sollton, z. B. „fallender Ton: hoch ansetzen …“; sonst Satzende/Frage, flache Melodie), Melodie und Tempo als Worte. Baustein `components/aufnahme-vergleich.tsx`, Logik `lib/speaking/vergleich.ts` (Schwellen an den Vorbild-Kurven geeicht). Die Heutige Runde nimmt beim Shadowing jetzt auch auf (Kurzfassung: Hören und Wörter).
- Vorbild-Kurven: `node scripts/content/vorbild-kurven.cjs` misst alle 9.838 Satz-Clips mit derselben F0-Messung wie die App (`vorbild-kurve.ts`), Thai mit Silbengrenzen aus der Silbenausrichtung der Tonprüfung (2.488 von 2.520). Ausgabe `assets/kurven/<lang>.kurven.yml` (JSON, 2,4 MB), geladen erst in der Sprechübung. Inkrementell; nach Studio-Läufen mit neuen Clips erneut starten. Katalog, Tonprüfung, Pakete und `metro.config.js` bleiben unberührt (`.yml` kennt Metro schon).
- Worterkennung auf iPhone und Android (`expo-speech-recognition` 57.1.1, Plugin in `app.json`): ausschließlich auf dem Gerät (`requiresOnDeviceRecognition`), die Zusage „keine Audiodaten an einen Anbieter“ bleibt wahr. Fehlt die Offline-Sprache, sagt die App das und bietet auf Android „Sprache laden“ an. „Sag es“ und Rollenspiel geben dem Erkenner die erwartete Antwort als Hinweis und wählen aus bis zu fünf Varianten die nächste (auch im Browser); der Hinweis „geht an den Browseranbieter“ steht nur noch im Browser. Shadowing/Nachsprechen erkennen die Wörter aus der eigenen Aufnahme (16-kHz-WAV im Cache, dieselbe Datei wie fürs Anhören) und markieren unsichere Wörter mit „?“, nie als „falsch“. Braucht einen neuen App-Build.
- 39 neue Texte in allen 10 Wörterbüchern, iOS-Berechtigungstext für Spracherkennung in en/de/es/th.
- iPhone-Build 8 von Apple abgelehnt (ITMS-90683: fehlender `NSPhotoLibraryUsageDescription`). Die Fotomediathek-Aufrufe stecken in `ExpoFileSystem` und `ExpoImage`, die App nutzt sie nie. Der Erklärtext sagt das ehrlich und steht in `app.json` (`ios.infoPlist` plus en/de/es/th).

## 28.10.2026

- Klick-Tests am Android-Emulator (`npm run e2e:android`, Anleitung `docs/klick-tests.md`): Ein kleiner Läufer mit Node und `adb` bedient die installierte App wie ein Nutzer. Er prüft Start und Übersicht, alle vier Reiter, die Sprachpaket-Liste, das Aufdecken einer Karteikarte, Kapitel 0 und öffnet in Thai, Spanisch und Deutsch jede Übung aller fünf Lernbereiche. `--frisch` spielt zusätzlich Einführung, eine ganze Karteikartenrunde und den Sprachwechsel durch, mit Emulator-Schnappschuss davor und danach. Texte kommen aus dem englischen Wörterbuch, Fehler landen mit Bildschirmfoto in `measurements/e2e/`.
- Tests aufgeräumt: Die Sammlung (1.700 Jest-Tests, 68 s; Skript-Tests 34 s) ist aktuell und schnell, kein Test braucht über 3,3 s; die Dateizeiten kommen vom Katalog-Laden. Entfernt: `situationSprachenFuerBruecke` (nur für den entfernten Gesprächs-Reiter, nur noch von einem Test benutzt) und das ungenutzte `hasAlphabet`; Testtexte zu `SITUATION_SPRACHEN` ohne Gesprächs-Reiter.
- Sprachpaket-Download, letzte Ursache (im Android-Emulator nachgestellt): Der Entpacker lag als `extractor.native.ts` neben `extractor.ts`. Metro nimmt auf iOS/Android bei `./extractor` die `.native`-Datei, dort fehlte `createPackExtractor`, jedes Entpacken scheiterte mit „undefined is not a function“ (Jest löst anders auf, Tests waren grün). Umbenannt in `zip-extractor.ts`; Wächtertest `platform-files.test.ts` verlangt gleiche Exporte bei `.native`-Paaren. Unerwartete Fehler nennen jetzt den Schritt (`[extract] …`). Im Emulator lädt, entpackt und aktiviert der Release-Build jetzt das spanische Paket.
- Übersicht auf dem iPhone (Nutzer-Screenshot): Der Verlauf hinter „Weiter lernen“ war nur ein Streifen oben, das Glanzlicht blieb als weißer Block stehen. `GradientFill` zeichnet auf Geräten jetzt per `experimental_backgroundImage` statt mit einem 100-%-SVG (Web unverändert). Die Sprachkarten brechen um: Der breite Download-Knopf hatte Name, Wortzahl und „fällig“ auf null Breite gedrückt; die Knöpfe rutschen jetzt in eine eigene Zeile.
- Sprachpaket-Download, eigentliche Ursache: `loadPackConfig` las `expo-constants` ohne `.default`. Im Store-Build war `expoConfig` dadurch leer, die App fiel still auf den Platzhalter `OWNER/REPO` zurück und fand für keine Sprache ein Paket (Knopf ohne Größe, „Laden fehlgeschlagen“). Neuer Test `config.test.ts` bildet das Modul wie im Build nach und prüft, dass `app.json` ein echtes Repo trägt. Unter „Laden fehlgeschlagen“ steht jetzt klein der technische Grund. `eas.json` kennt die App-Store-Connect-ID, der Upload fragt nicht mehr nach der Apple-ID.
- Sprachpaket-Download auf dem iPhone repariert: Beim ersten Download gab es den Ordner `Dokumente/packs` noch nicht, iOS lehnte das Schreiben der Zip ab. Der Downloader legt ihn jetzt vorher an. Das Test-Dateisystem verhielt sich nachsichtiger als das Gerät (legte fehlende Ordner still an und hatte `packs` vorab); es verlangt jetzt wie iOS einen vorhandenen Zielordner, ohne den Fix schlagen zwei Tests fehl.
- Animationen ruhiger auf dem iPhone (Ruckeln und Grafikfehler gemeldet): Blütenblätter kippen flach (Stauchung statt 3D-`rotateY` mit `perspective`, das flackerte), Zweige, Vorhänge, Laternen, Dunst und Blätter werden einmal als Bild zwischengespeichert (`shouldRasterizeIOS`/`renderToHardwareTextureAndroid`), die gemalten Hintergründe zoomen nicht mehr, rund ein Drittel weniger fallende Blätter.

## 26.10.2026

- Repo umbenannt in `jaschinski97-ops/sprachbluete`: Paket-Quelle (`app.json` → `extra.pack.repo`), Doku und Webseite angepasst. Webseite jetzt unter https://jaschinski97-ops.github.io/sprachbluete/ (Datenschutz: …/datenschutz.html).
- Neuer Name **Sprachblüte** und neues Logo (Kirschblüte in den App-Farben mit Jade-Sprechblase auf Nachtblau; App-Icon, Android-Icons, Splash, Favicon aus `assets/images/logo.svg`, erzeugt mit `scripts/logo.cjs`). Bundle-ID/Package `com.sprachbluete.app`, Markenname oben in der App in allen 10 Sprachen, Splash-Overlay im neuen Nachtblau und quadratisch.
- Sprachpakete v1 für th, en, es, de als GitHub-Releases veröffentlicht (Nutzerentscheidung: Store-App lädt Medien per Download, Profil `production`).
- Webseite auf GitHub Pages (Branch `gh-pages`): Startseite mit Support, Datenschutzerklärung (de) und Privacy Policy (en).
- `docs/release-mac.md`: Release-Ablauf für das MacBook.
- Hörclips komplett im Katalog: alle vier Lernsprachen mit Wörtern, Beispielsätzen und Dialogzeilen (gemini-3.8-flash-tts, Stimme Kore), dazu die 616 Begriffsbilder. Rund 30 Thai-Clips fehlen nach Ton-Gate-Verwurf; dort spricht die Systemstimme. Medien ~437 MiB.
- `content:integrity` rechnet die Thai-Solltöne jetzt wie die Übernahme aus Schrift und Umschrift (`sollToeneFuerClipAusSchrift`), auch für Dialogzeilen. Vorher meldete sie jede so geprüfte Dialogzeile als „Status verändert“.

## 25.10.2026

- Tageslimit des Anbieters stoppt Studio-Läufe sofort (`lib/generation/tageslimit.ts`): Gemini erlaubt für `gemini-3.8-flash-tts` auf Tier 2 nur 10.000 Anfragen pro Tag, danach kommt 429 „requests per day limit exceeded“, auch mit Guthaben. Vorher versuchte der Lauf jeden restlichen Eintrag einzeln; jetzt endet er mit „Tageslimit erreicht, weiter ab …“ (Zeit aus der Fehlermeldung) im Feld „Letzter Lauf“.
- Schleier: Auf breiten Bildschirmen liegt der Übergang außerhalb der Inhaltsspalte, die Spalte ist ganz abgedeckt.
- Testrunde als neuer Nutzer (eigene Runde plus vier Test-Agenten in getrennten Browser-Speichern), Funde behoben:
  - „Weiter lernen“ öffnet das aktive Lernziel; vorher fragte der Lern-Reiter neue Nutzer noch einmal nach der Sprache.
  - Kapitel 0: feste Umschrift für alle 44 Konsonanten-Merkwörter (`MERKWORT_UMSCHRIFT`, Test gegen Tonregeln und Umschrift-Wächter); seit dem Neuaufbau fehlte sie bei Merkwörtern, die nicht im Wortschatz stehen.
  - Tonfarben-Legende zeigt die Tonzeichen der Umschrift (a, à, â, á, ǎ) statt der Thai-Tonzeichen; ่ = „tief“ stimmte für die Tiefklasse nicht und widersprach „Ton herleiten“.
  - Hörübung hängt ohne Systemstimme nicht mehr: Die Stimmenliste hat ein Zeitlimit von 1,5 s (expo-speech wartete im Browser ohne Stimmen endlos).
  - „Satz verstehen“ zeigt bei falscher Antwort „Nicht ganz“ als Text; alle `ThemedButton` haben einen Screenreader-Namen.
  - Buchstabieren zeigt Buchstabe plus Name oder Lautschrift („A /eɪ/ – N en“); „Mit Akzentzeichen“ nur bei Lösungen mit Akzent; „Ich koche.“ statt „Ich mache Essen.“
  - Hindi: Ton, Silbe und Betonung waren maschinell als „Vokal“, „Betonung“ bzw. „Anspannung“ übersetzt (51 Texte); Lautschrift-Hinweis in allen 10 Sprachen korrigiert (vorher „Romanisierung“); Wortstellung von „anhören“ in fr/ar/zh.
  - Dialoge über den Helper neu geliefert: spanischer Tipp „«tú» mit Akzent heißt ‚du‘“ (die Überschrift beschrieb vorher den Fehler), „Ja, das sind sie.“, „Dieser Kaffee hier ist für dich. Bitte schön!“, chinesische Satzzeichen in 25 Dialogen in Vollbreite.
  - Ton-Notstopp entfällt für bewährte Stimmen (≥ 50 bestandene Thai-Clips im Katalog). Beim Fortsetzen standen die zuvor durchgefallenen Wörter vorn, die Stichprobe stoppte Thai, obwohl Kore 564 Clips bestanden hatte.
- Lesbarkeit und Akku: Ein Schleier in der Grundfarbe liegt hinter der Inhaltsspalte (Blütenzweige verdeckten Untertitel, Stufen-Reiter und „Karte 1 von 20“). In Übungen steht die Szene still; alle Deko-Animationen ruhen 45 s nach der letzten Berührung (`lib/aktivitaet.ts`) und laufen dann an derselben Stelle weiter (vorher sprangen Zweige und Blätter nach jeder Pause). Das Glanzlicht bewegt sich per `translateX` statt `left` und ohne Dauerschleife zwischen den Durchläufen. Produktions-Build im Browser: Seite nach 0,17 s, Fälligkeitszahl nach 0,45 s, 33 MB Speicher.
- Aufgeräumt: ungenutztes `usePulse` entfernt, Gemini-Endpunkt nur noch in `providers/http.ts`, Fehlmotiv-Liste der alten Bilder geleert (`reviewed-assets.ts`), Bildprüf-Dokus der alten Bilder entfernt, historische Berichte nach `docs/archiv/`. 16 bisher kaum kommentierte Komponenten und Hooks kommentiert (nur Kommentare, per Compiler-Vergleich geprüft). README aktualisiert.
- Geschützte Bereiche: `docs/geschuetzte-bereiche.md` (in AGENTS.md verankert) nennt sieben fertige Bereiche mit 40 Dateien, Gründe und Schnittstellen; `scripts/schutz.test.cjs` meldet jede Änderung, `node scripts/schutz.cjs freigeben <datei>` trägt eine freigegebene Änderung ein.
- Lizenzen: Code PolyForm Noncommercial 1.0.0 (`LICENSE.md`), Inhalte CC BY-NC-SA 4.0 (`LICENSE-CONTENT.md`), beide © 2026 Nico Jaschinski.
- Katalogbilder auf 512-Pixel-WebP verkleinert (`content-plan/verkleinere-bilder.cjs`): Gemini liefert 1024er JPEGs mit rund 380 KB, die App zeigt höchstens 512 Pixel. Alle 616 Bilder gingen als neue Fassung durch die Helper-Prüfung (Qualität 85, optisch gleich): 237 MiB → 8,4 MiB. Damit passen alle geplanten Hörclips ins 512-MiB-Budget; vorher wäre der Clip-Lauf spätestens bei Deutsch am Budget gescheitert.
- Studio-Läufe brechen nicht mehr ab, wenn der Helper einen einzelnen Eintrag ablehnt. Bisher beendete eine einzige Ablehnung (z. B. ein Thai-Clip, der bei der zweiten Tonprüfung im Helper durchfiel) den ganzen Lauf; der erste Gemini-Hörclip-Lauf stoppte so nach 1.172 Thai-Wörtern. Jetzt antwortet der Helper bei einer Ablehnung oder Vertragsverletzung mit 422, das Studio zählt den Eintrag und arbeitet weiter; der nächste Lauf erzeugt ihn neu. Abbruch nur noch bei echten Fehlern (Budget, Helper weg, Lauf nicht mehr aktiv).
- Das Ergebnis eines Laufs (übernommen, abgelehnt mit Gründen, Tonstopps, Abbruchgrund) steht nach dem Neuladen am Laufende weiter im Studio („Letzter Lauf …“, `src/dev/last-run.ts`, localStorage). Vorher sprang die App zur Übersicht und die Meldung war weg.
- Zwei Katalogtests passen zum Zwischenstand der Clip-Läufe: Sprachen ohne Clips werden beim Clip-Abgleich übersprungen, und die schlanke App-Fassung muss nur noch kleiner als der volle Katalog sein (mit Satzbedeutungen in 10 App-Sprachen liegt sie bei rund 80 %).

## 24.10.2026

- 200 neue Dialoge im Katalog (je Lernsprache 25 Anfänger, 15 Fortgeschritten, 10 Profi), von Claude geschrieben statt eines bezahlten Studio-Laufs. Wortplanung wie im Studio (je Dialog die nächsten 20 noch nicht abgedeckten Wörter plus 4 zum Wiederholen), Prüfung mit dem Studio-Parser, Thai-Zeilen zusätzlich gegen Tonregeln und Umschrift. Englisch, Spanisch und Deutsch wurden danach Korrektur gelesen (u. a. „I send them now“ → „I'll send them now“); fünf geänderte deutsche Korrektur-Hinweise in alle Sprachen nachgezogen. Die Dialoge sind jetzt die Kapitel unter „Lernen“. Der Preis-Test von Kapitel 0 prüft nicht mehr feste Beträge, sondern dass mindestens ein Preis je Sprache wortgleich in den Dialogen steht.
- Neuer Wortschatz im Katalog: 7.860 Wörter (th 1.995, en 1.973, es 1.934, de 1.958), von Claude zur gemeinsamen Begriffsliste geschrieben (Opus, Rest mit Sonnet), alter Bestand wiederverwendet, wo er passte. Je Wort Begriffskennung, Stufe, Bedeutungen und neuer stufengerechter Beispielsatz in den 10 App-Sprachen. Vor der Übernahme: Schema- und Regelprüfung, Thai-Tonregeln für jedes Wort und jeden Satz, Umschrift-Wächter (117 Anlaute ohne Behauchung, z. B. „tiam“ statt „thiam“, und „ʉʉa“ statt „ʉa“ korrigiert), 5 doppelte Thai-Wörter entfernt, Stichproben je Sprache. Übernahme über die Helper-Routen mit `content-plan/liefere-woerter.cjs`; `generatedAt` folgt dem Begriffsrang, weil die App danach die Häufigkeit ordnet. Katalog-Tests, die Dialoge bzw. Hörclips brauchen, werden übersprungen, solange diese fehlen.
- Ton-Gate nutzt die Thai-Tonregeln als Soll-Ton-Quelle (`src/lib/content/soll-toene-schrift.ts`, angeschlossen in `scripts/content/pipeline.cjs` und der automatischen Übernahme): Für jeden Thai-Clip werden Text und Umschrift bestimmt (Wort, Beispielsatz oder Dialogzeile) und gegen die Schrift abgeglichen. Stimmen sie überein, prüft das Gate gegen diese Töne; Dialogzeilen sind damit erstmals prüfbar. Widersprechen sie sich, bleibt der Clip „ungeprüft“ mit Grund, statt verworfen zu werden.
- Thai-Ton-Gate `f0-syllables-6` (gemessen am alten Korpus mit 3.966 Clips, `npm run content:tone-eval`): Falsche Freigaben bei absichtlich falschen Tonfolgen sinken von 20,8 % auf 2,3 % (eine falsche Silbe: 35,1 % → 4,0 %, umgedrehtes Signal 18,4 % → 4,1 %). Dafür werden echte Clips seltener sicher bestanden (51,4 % → 37,6 %), der Rest bleibt „ungeprüft“ statt verworfen; Verwürfe echter Clips bleiben bei 0,1 %. Silbengrenzen werden mit der Silbenstruktur aus der Umschrift ausgerichtet (`silben-ausrichtung.ts`, `silbenbau.ts`), fallend und steigend brauchen eine klare Form, Soll-Töne können vom Aufrufer kommen (`checkThaiTone(…, { sollToene, sollRoman })`). Einsilbig mittel/tief bleibt mit den alten Stimmen unprüfbar; mit der Gemini-Stimme neu messen (Kalibrierlauf).
- Thai-Tonregeln aus der Schrift (`src/lib/thai/tone-rules.ts`, Ausnahmen in `tone-exceptions.ts`, Doku `docs/thai-tonregeln.md`): berechnet den Ton jeder Silbe aus Konsonantenklasse, Vokallänge, toter/lebender Silbe und Tonzeichen und vergleicht ihn mit der Paiboon-Umschrift. 538 von 539 Wiktionary-Wörtern bestätigt, keine Fehlalarme, alle 830 absichtlich verfälschten Silben erkannt. Prüft in `pruefeVocabDoc` (Studio und Helper verwerfen Thai-Wörter mit Ton-Widerspruch), in `content:integrity` (auch Dialogzeilen) und als Werkzeug `npm run content:thai-tones -- datei.json`. Unsicheres wird nie geraten, sondern als Hinweis gemeldet. Schnittstelle fürs Audio-Ton-Gate: `sollToeneAusSchrift`.
- Gemini-TTS für Thai: Die Tonanweisung `th-ton-gemini-1` geht als `speech_metadata.style` mit, nie im gesprochenen Text. Studio → Audio → „Thai-Töne kalibrieren“: 60 feste Wörter (Minimalpaare wie ไก่/ไข่, มา/ม้า/หมา) mit bis zu 3 Stimmen erzeugen (der einzige bezahlte Teil, startet nur der Nutzer), Ton-Gate-Bericht je Stimme mit Empfehlung, Stimm-Referenz unter `_Local/tone-calibration/`.
- Thai-Sprechübung nimmt auch Wörter mit regelgeprüften Tönen („regelgeprüft“ im KI-Vermerk), nicht nur KI-kreuzgeprüfte.
- Nur noch 10 App-Sprachen (Nutzerentscheidung, damit der frische Inhalt schneller entsteht): Deutsch und Thai plus die meistgesprochenen Sprachen, also de, en, es, th, ar, zh, hi, fr, bn, pt. Russisch, Urdu, Indonesisch, Japanisch, Marathi, Telugu, Türkisch, Tamil, Vietnamesisch und Koreanisch sind entfernt (Wörterbücher, Sprachwahl, Datumsformat, UI-Generator); ihre Systemsprache fällt auf Englisch zurück. Die Wörterbücher bleiben in der Git-Historie. Wortbedeutungen, Beispielsätze und Dialoge werden nur noch in diesen 10 Sprachen erzeugt.
- Dialog-Vorgabe im Studio jetzt 25 Anfänger, 15 Fortgeschritten, 10 Profi (Nutzerentscheidung; passend zu 1.200/600/200 Wörtern).
- Alten Inhalt gelöscht (Nutzerentscheidung, frischer Neuaufbau): alle Wörter, Hörclips, Bilder und Dialoge aller vier Lernsprachen, über die Lösch-Route des Studios (Katalog, Entwürfe und Mediendateien gemeinsam). Wiederverwertbar bleibt alles: der alte Katalog unter `_Local/reuse/` mit dem Quell-Commit für die Medien, die 3.967 Thai-Clips mit Soll-Tönen als Messkorpus für das Ton-Gate unter `_Local/tone-corpus/`. Sechs Tests, die den echten Katalog vergleichen, werden bei leerem Katalog übersprungen.
- Keine Motiv-Vorschau mehr für den Admin (Nutzerentscheidung): Studio, Doku und Kurzstand verlangten, dass jedes Bild in einer Vorschau auf Motivpassung geprüft wird. Bilder gehen nach der technischen Prüfung (dekodierbar, ohne Text im Bild gebaut) wie bisher automatisch in den Katalog, bei jedem Anbieter; die Texte sagen das jetzt so.
- Umbau vor dem frischen Inhaltslauf (Nutzerwunsch: alle Wörter überall nutzen, nichts doppelt erzeugen):
  - Reiter „Gespräch“ entfernt. Jeder Dialog ist ein Kapitel unter „Lernen“; Rollenspiel und Lesetexte gibt es dort weiter.
  - Wortschatz-Erzeugung im Studio: Jedes neue Wort bekommt eine sprachübergreifende Begriffskennung (`concept: 'c:apple'`, bei Mehrdeutigkeit `c:bank_money`) und seinen Beispielsatz in allen 20 App-Sprachen (`exampleTranslations`). Wort und Satz passen zur gewählten Stufe (Anfänger z. B. höchstens 8 Wörter, ein Hauptsatz). Der KI-Auftrag kennt die vorhandenen Begriffe aller Lernsprachen, die Kreuzprüfung prüft Begriff und Satzübersetzungen mit. Neue Wörter ohne Begriff oder Übersetzungen verwirft der Helper; ältere bleiben gültig. Wortpaket jetzt standardmäßig 20 statt 50 Wörter, weil die Antworten länger werden.
  - Satzübungen wachsen mit: Satz verstehen, Shadowing, Nachsprechen und Diktat wählen ohne Kapitel aus allen Wörtern der Stufe, wacklige gelernte zuerst, dazu wenige neue. Die feste Grenze von 400 Wörtern entfällt. Die Satzbedeutung kommt aus der App-Sprache (`exampleTranslations`); bis neue Wörter erzeugt sind, sehen nicht-deutsche Oberflächen weiter Dialogsätze. Auch Diktat-Auflösung, Heutige Runde, „Sag es“ und das Lernbeispiel nutzen die Übersetzung der App-Sprache. Der App-Katalog verteilt die Satzübersetzungen auf die Dateien je App-Sprache.
  - Bilder je Begriff: Ein Bild für alle Lernsprachen statt eines je Wort. Der Bildlauf überspringt Begriffe, die schon ein Bild haben (aus jeder Sprache), und zeigt die Ersparnis; eine neue Lernsprache bekommt vorhandene Bilder mit. Kulturabhängige Begriffe (Geld, Essen) können je Sprache ein eigenes Bild bekommen. Begriffsbilder werden erst mit dem letzten Wort ihres Begriffs gelöscht, Sprachpakete enthalten jedes gemeinsame Bild, das sie brauchen. Alte Wortbilder bleiben gültig und zählen nicht als Ersparnis.
  - Dialoge aus dem Wortschatz: Statt des festen Rasters (236 je Sprache) wählt man die Anzahl je Lernsprache und Stufe (Vorschlag 20/15/10) und sieht, wie viele Wörter das abdeckt. Jeder Dialog wird um die nächsten 20 noch nicht abgedeckten Wörter gebaut (plus 4 zum Wiederholen) und speichert sie (`vocabIds`); die Kapitel üben genau diese Wörter. Fehlende Zielwörter meldet das Studio, sie kommen im nächsten Lauf wieder dran. Stufen ohne Wörter sagen das klar.
  - Gebaut in vier parallelen Sessions; tsc, Jest (1.456), Skripttests und `content:integrity` grün, Lernen und Studio im Browser geprüft. Kein bezahlter Lauf.
- Neue Übung „Wortliste“ unter Lernen → Wortschatz (Nutzerwunsch): 20 Wörter links, Bedeutungen rechts. „Start“ verdeckt eine Seite, man trägt alles ein, „Alle prüfen“ wertet aus, dann kommen die nächsten 20. Zwei Richtungen: „Bedeutung eintragen“ (Vorgabe) und „Wort eintragen“ (gleiche Prüfung wie die Schreibübung, mit Zeichenpalette für Thai, Deutsch, Spanisch).
  - Auswahl: erst wacklige Wörter (fällig oder zuletzt falsch), dann neue in Häufigkeitsreihenfolge, zuletzt sichere zum Auffüllen. Keine Neu-Grenze, die Liste ist zum Lernen neuer Wörter da.
  - Jede Antwort schreibt dieselbe Karte fort wie Karteikarte und Schreibübung und zählt als Wiederholung; dazu das Übungsgedächtnis, damit Falsches in der nächsten Liste vorn steht. „Wort eintragen“ bewertet wie die Schreibübung (Gut/Schwer/Nochmal). „Bedeutung eintragen“ gibt höchstens „Schwer“, weil die Karte das Bilden des Worts abfragt und Wiedererkennen deren Abstand sonst zu weit streckt.
  - Bedeutungen werden großzügig geprüft (Groß/klein, Artikel, Klammern, fehlende Akzente, kleiner Vertipper bei längeren Wörtern). Für Synonyme, die der Katalog nicht kennt, gibt es „Zählt doch“ (zählt als „Schwer“). Gespeichert wird beim Weitergehen oder Verlassen.
  - Logik in `src/lib/word-list.ts` (mit Tests), Oberfläche `src/components/word-list-runner.tsx`.
- Einführung beim ersten Start (Nutzerwunsch): vier kurze Seiten zu Lernsprache, Kapitelweg, kurzer Runde und den fünf Bereichen. Danach jederzeit unter Einstellungen → „Einführung“ (`src/lib/intro.ts`, `src/components/intro-guide.tsx`, Merker `meta/intro-seen`).
- Texte in allen 20 App-Sprachen; die Bereichsbeschreibung „Wortschatz“ nennt jetzt Karteikarten und Wortliste.
- Telugu: Der Reiter „Lernen“ hieß „కలవరం“ (Unruhe), jetzt „నేర్చుకోండి“.

## 23.10.2026

- Neue Optik „Kirschblüte“ (Nutzerwahl aus zwei Entwürfen), ersetzt „Nachtflug“. Tag und Nacht folgen der Systemeinstellung: tagsüber Frühlingshimmel mit Sonne, nachts Anime-Nachthimmel mit Mondschein. Karten als Glas, Hauptknöpfe in Jade (翡翠) statt Pink, Sprach-Abzeichen als rosa Mon, Pinselstrich unter den Seitentiteln. Alle Kontrasttests gelten weiter.
  - Jeder Reiter hat sein eigenes, bewegtes Motiv (`src/components/sakura-scenes.tsx`): Übersicht Blütenzweige, die sich im Wind wiegen; Lernen Trauerkirsche mit wehenden Blütenvorhängen; Gespräch schwingende Papierlaternen; Fortschritt Fluss mit Holzbrücke zwischen Kirschbäumen (nah am Vorbild des Nutzers), Glitzern und treibenden Blättern auf dem Wasser; Einstellungen Fuji am See mit ziehendem Dunst. Überall fallen Blütenblätter mit 3D-Taumeln. Unsichtbare Reiter und „Bewegung reduzieren“ halten alles an.
  - Fluss und Fuji sind gemalte Hintergründe, lokal mit FLUX.2 klein über ComfyUI erzeugt (Tag und Nacht, zusammen 620 KB WebP unter `assets/images/szenen/`), mit langsamem Zoom.
- Hell/Dunkel im laufenden Betrieb umschalten mischte die Farben: Ein verdeckter Reiter verpasste den Wechsel und blieb im alten Modus (helle Fläche, helle Schrift). Der Web-Hook `useColorScheme` liest den Modus jetzt bei jedem Rendern (`useSyncExternalStore`) statt ihn je Komponente zu speichern; das Wurzel-Layout nutzt denselben Hook.
- Einstellungen → „Tag & Nacht“ (Nutzerwunsch): „Wie das Gerät“ (Vorgabe), „Tag“ oder „Nacht“. Die Wahl gilt sofort in allen Reitern, auch für die gemalten Hintergründe, und bleibt nach Neustart erhalten (Sammlung `meta`, Schlüssel `appearance`, `src/lib/appearance.ts`). Nativ zieht `Appearance.setColorScheme` Statusleiste, Tastatur und Systemdialoge mit; im Web folgt die Seitenfläche über `data-erscheinung` in `global.css`. Texte in allen 20 App-Sprachen.
- Leuchten um Schrift fehlte im Web ganz (Seitentitel, Untertitel, Thai-Gruß): Farbe und Radius standen in zwei Stilobjekten, react-native-web baut den Schatten aber je Objekt. Neuer Baustein `textGlow()` in `fx.tsx` hält beides zusammen. Die Abschnittsnamen der Einstellungen („Allgemein“, „Entwicklung“) leuchten jetzt ebenso und sind nachts über dem Fuji-Bild lesbar.
- Studio „Turbo“ (Nutzerwunsch: sehr viel frisch erzeugen). Vorher lief jede Erzeugung streng nacheinander mit festen Pausen (Gemini-Audio 6,5 s je Clip, Dialoge 0,4 s, Bilder 0,8 s), der Wortschatz eine Sprache und ein Prüfpaket nach dem anderen.
  - Parallele Aufrufe über eine Drossel (`src/lib/generation/drossel.ts`): Jeder Generator hat unter „Erweitert“ das Feld „Gleichzeitige Anfragen“ (Werkswerte DeepSeek 8, Gemini/OpenAI 4, OpenAI-Bilder 2, Helper 3, ComfyUI und lokale Texte 1). Meldet der Anbieter 429 oder Überlastung (503), halbiert die Drossel die Zahl, hält alle Aufrufe an, bis die genannte Wartezeit (Retry-After, Geminis `retryDelay`, sonst 2–60 s) um ist, und wiederholt denselben Aufruf; nach Erfolgen in Folge darf wieder einer mehr laufen. Ein aufgebrauchtes Tageskontingent wird sofort gemeldet statt wiederholt. HTTP-Fehler tragen dafür Status und Wartezeit (`HttpStatusError`).
  - Wortschatz: alle Sprachen gleichzeitig (jede arbeitet ihre Pakete weiter nacheinander ab), die Prüfpakete eines Wortpakets ebenfalls; Erzeuger und Prüfer desselben Anbieters teilen sich eine Drossel. Eigenes Feld „Gleichzeitige Anfragen (Erzeuger)“.
  - Helper: Die automatische Übernahme liest je Eintrag nicht mehr Katalog und Stage von der Platte (zusammen rund 85 MB), leitet keinen Prüfbericht mehr ab und schreibt die 42-MB-Stage nicht neu. Die Sicherung ist ein Journal `.content-studio/automatic-delivery.ndjson` (eine Zeile je Eintrag) statt einer bei jedem Eintrag komplett neu geschriebenen Datei; eine alte `automatic-delivery.json` wird beim Start weiter übernommen.
  - Die Wortschatz-Karte holt je Paket nur noch `GET /vocabulary` (Sprache, Wort, Stufe; 0,45 MB) statt zweimal `/state` (73 MB samt Prüfbericht).
  - Nicht gegen echte Anbieter gemessen (kein bezahlter Lauf); wie weit die Gleichzeitigkeit trägt, hängt am Ratenlimit des eigenen Kontos.
- Studio: DeepSeek als Textanbieter für Wortschatz (Erzeuger und Prüfer) und Dialoge, mit eigenem Schlüssel unter „Anbieter & Schlüssel“ (Nutzerwunsch). OpenAI-Format an `api.deepseek.com/chat/completions`, direkt aus dem Browser (CORS-Preflight von localhost:8081 am 23.10.2026 gemessen). `deepseek-flash` läuft ohne Denken (schnell, für die Erzeugung), jedes andere Modell wie `deepseek-v4-pro` mit Denken (gründlich, als Prüfer, mindestens 32.768 Ausgabe-Tokens). Zeitlimit 20 Minuten. Das Wortschatz-Budget rechnet mit dem oberen Ende der gemeldeten Preise. Nicht gegen die echte API geprüft (kein bezahlter Lauf).
- Studio, Hörclips: Der Anbieter sprang beim Öffnen still auf „ChatGPT (Helper)“, sobald der Helper antwortete und Audio auf Gemini stand — auch wenn Gemini bewusst gewählt war, und die Umstellung wurde gespeichert. Bisher fiel das nur nicht auf, weil `/state` beim großen Katalog (73 MB) länger als das 1,5-s-Zeitlimit brauchte; nach dem Löschen für den frischen Lauf hätte es gegriffen. Die gespeicherte Wahl gilt jetzt unverändert (`helperAudioAvailable` und `HELPER_AUDIO_PROVIDER` entfernt).
- Studio, Hörclips: Ein Lauf spricht mit genau einer Stimme, der eingetragenen oder dem Vorschlag des Anbieters (Gemini: Kore). Die Karte versprach „Stimmen wechseln im Lauf abwechselnd durch“; die Rotation griff aber nie, weil ein leeres Feld immer mit dem Vorschlag gefüllt wird. Toter Rotationscode entfernt, Text korrigiert. Beim Helper stand „Pause je Aufruf: 2,2 Sekunden“, tatsächlich fragt der Lauf alle 0,5 s und der Helper hält selbst 30 Aufrufe pro Minute ein; so steht es jetzt da.
- ComfyUI unter Linux: `scripts/content/setup-local-images.sh` richtet ComfyUI, PyTorch mit CUDA und die drei FLUX-Dateien unter `_Local/comfy/` ein (Prüfsumme des Bildmodells wird geprüft), `start-local-images.sh` startet es auf 127.0.0.1:8188.

## 22.10.2026

- Neue Optik „Nachtflug“ (Nutzerwunsch: letzte Politur vor der Veröffentlichung):
  - Palette: Nachtblau-Violett statt Schwarz (hell: kühles Weiß mit violettem Stich), Karten als Glas mit feiner Kante über einer langsam wandernden Aurora (drei Farbschleier, 22 s je Schleife; pausiert auf unsichtbaren Reitern und bei „Bewegung reduzieren“). Alle Kontrasttests gelten weiter; neu geprüft wird die Schrift an beiden Enden des Knopf-Verlaufs.
  - Effekt-Bausteine in einer Datei `src/components/fx.tsx`: Aurora, Verlaufsfläche, Glanzlicht, federnder Druck, gestaffeltes Einblenden, Karteikarten-Übergang (neue Karte gleitet herein, Aufdecken dreht sie um), Fortschrittsbalken mit Verlauf, hochzählende Kennzahlen.
  - Hauptknöpfe mit Verlauf Violett → Türkis und Leuchten; „Weiter lernen“ zusätzlich mit wanderndem Glanzlicht. Sprachen als Glas-Karten mit Sprach-Abzeichen, Lernbereiche und Gesprächsthemen mit Symbolen, Seitentitel mit Leuchtstrich, Thai-Gruß federt Silbe für Silbe herein und leuchtet in der Tonfarbe. Web-Leiste unten schwebend als Glas mit Verlaufspille; native Reiterleiste in den neuen Farben.
  - „100 %“ brach in der Fortschritts-Kachel um (geschütztes Leerzeichen).
- Eigenes App-Icon statt Expo-Vorlage: glänzende 3D-Sprechblase (Violett → Türkis, drei Punkte) auf nachtblauem Grund, in Blender gerendert. Dazu Android-Ebenen (Vordergrund im sicheren Bereich, Hintergrund, einfarbig), Splash und Favicon; nativer Splash und Startüberblendung in Nachtblau mit der Sprechblase. Vorlagenreste `assets/expo.icon` und `expo-logo.png` entfernt.
- Aufgeräumt: Zwei Datendateien (`german-verb-forms.json`, `english-grapheme-groups.json`), die nur ein eigener Test las, entfernt. Zwei alte Typfehler in `i18n/index.test.ts` behoben (tsc jetzt fehlerfrei). Jest kennt Reanimated/Worklets über deren Attrappen.

- Übersicht: Im Sprachpaket-Build (App für Handy) steht neben „Lernen“ jetzt ein eigener „Download · Größe“-Knopf je Sprache (Nutzerwunsch); vorher ersetzte „Laden“ den Lernen-Knopf, bis das Paket da war. Lernen geht auch ohne Paket (Texte liegen in der App, nur Ton und Bilder fehlen). Während des Ladens zeigt der Knopf den Fortschritt, bei neuer Version „Aktualisieren · Größe“; ist das Paket aktuell oder noch keins veröffentlicht, verschwindet er. Deutsche Beschriftung „Download“ statt „Laden“. Im Web gibt es keinen Knopf, dort kommen die Medien vom Server.
- Paket-Repo in `app.json` eingetragen: `jaschinski97-ops/nico_sprachApp_Linguistik` (öffentlich). Noch keine Pakete veröffentlicht.
- Studio, Anbieter Gemini: Vorgabemodelle laut Google-Doku jetzt `gemini-4-argon` (Texte), `gemini-3.8-flash-tts` (Hörclips), `gemini-nano-banana-2.1` (Bilder); die 2.5-Modelle gibt Google seit 18.09.2026 nur noch bisherigen Nutzern frei. Für Gemini 4 Zeitlimit 20 statt 5 Minuten und mindestens 32.768 Ausgabe-Tokens, weil die Denk-Tokens in die Grenze zählen (die Kreuzprüfung mit 4.000 wäre sonst leer geblieben). Gedanken-Teile einer Antwort werden nicht als Text übernommen. Nicht gegen die echte API geprüft (kein bezahlter Lauf).

- Freie Übungen wählen nach dem Lernstand (Nutzerentscheidung): gelernte, wacklige Wörter zuerst, je Runde nur wenige neue (20 %, mindestens eins), danach gut Sitzendes, erst dann weitere neue. Vorher zählte ein nie gelerntes Wort als „am wackligsten“; bei 2.000 Wörtern kamen in Hören, Schreiben, Sprechen, Artikel, Tönen und „Sag es“ fast nur nie gelernte Wörter dran, gelernte wacklige praktisch nie (Probe: 0 von 40 Aufgaben). Wer noch nichts gelernt hat, bekommt eine Runde aus den häufigsten neuen Wörtern. Kapitel und Heutige Runde (feste Wortlisten) behalten ihre Auswahl ohne Neu-Grenze. Gemeinsamer Baustein `src/lib/practice-selection.ts`.
  - Übungsgedächtnis je Wort (`src/lib/word-practice.ts`, neue Sammlung `practice`): Auswahlübungen, Heutige Runde und Diktat speichern jede Antwort je Wort. Was in den letzten 12 Stunden richtig war, pausiert; mehrmals richtig in Folge macht ein Wort einige Tage weniger dringlich, eine falsche Antwort holt es nach vorn (Halbwertszeit 3 Tage). Die Abstände der Karteikarten bleiben unberührt (AE-16). Vorher zogen Auswahlübungen ohne Kartenfortschritt Runde für Runde dieselben rund 30 Wörter.
  - Das Diktat wählt jetzt ebenso statt rein zufällig; ein nicht bestandenes Diktat holt den Satz bald zurück, ohne die Karte zu bewegen.
  - Die Thai-Sprechübung gewichtet nach der Lernrichtung der Oberfläche statt immer nach `de_to_th`.
  - Die Sicherung enthält das Übungsgedächtnis (optional, gleiche Formatversion); ältere Sicherungen setzen es beim Einspielen zurück, kaputte Einzeleinträge werden übergangen.
  - Grammatik-Kleinstübungen, Lesetexte und Satzübungen wählen weiter zufällig.

## 18.10.2026

- Übersetzungen je App-Sprache (Schritt 1b aus `docs/katalog-je-lernsprache-konzept.md`): Jede Lernsprache hat eine Basisdatei ohne die Übersetzungen der 20 App-Sprachen und je App-Sprache einen eigenen Teil (`<lang>-<ui>.catalog`). Geladen werden nur App-Sprache und Englisch, auf das die Bedeutungen ohnehin zurückfallen. Hörclips stehen in der Basis als kompakte Tabelle.
  - Wechselt die App-Sprache, lädt die App zuerst die passenden Teile der geladenen Lernsprachen und schaltet dann um; ein Fehler hält die Umstellung nicht auf.
  - Gemessen auf dem Android-Emulator (API 36, Release-APK mit Sprachpaket-Medien, Thai-Profil, Median aus 12 Kaltstarts, alle Stände im selben Emulator-Start) und im Web (frischer Tab, je eine Messung). „Zukunft“ ist ein synthetischer Katalog mit je Lernsprache 250 weiteren Dialogen, 2.000 Wörtern Fortgeschritten/Profi und 7.000 Clip-Einträgen (schlank 65 statt 14 MB):

    | | Start | Speicher (PSS) | JS-Heap | Bytecode | Web-Heap | Web bis DOMContentLoaded |
    |---|---|---|---|---|---|---|
    | vorher | 1.741 ms | 268 MB | 43,9 MB | 83,2 MB | 59,5 MB | 303 ms |
    | Schritt 1 | 1.109 ms | 219 MB | 38,8 MB | 75,6 MB | | |
    | Schritt 1 + 1b | 1.074 ms | 218 MB | 37,2 MB | 75,3 MB | 27,4 MB | 124 ms |
    | Zukunft, vorher | 2.732 ms | 404 MB | 121,1 MB | 129,7 MB | 204,6 MB | 895 ms |
    | Zukunft, Schritt 1 | 1.505 ms | 275 MB | 54,6 MB | 75,4 MB | | |
    | Zukunft, 1 + 1b | 1.298 ms | 259 MB | 45,2 MB | 75,5 MB | 31,3 MB | 129 ms |

  - Die absoluten Startzeiten schwanken stark zwischen Emulator-Starts (in einem anderen Start lag Schritt 1 bei ~620 ms); verglichen wird nur innerhalb eines Starts. Thai lädt beim Start 2,2 statt 3,4 Mio. Zeichen (Ladetor nach 50 ms, Parsen 11 ms), mit dem Zukunftskatalog 5,5 statt 12,6 Mio. (Ladetor 119 statt 271 ms). Sprachwechsel Thai → Spanisch in der Übersicht: 66 ms.
  - JS-Bundle Android (Sprachpaket-Build) 13,3 → 5,3 MB, Web-JS 19,8 → 4,1 MB (Zukunft: 60,9 bzw. 91,3 MB auf heutigem Weg, 5,4 bzw. 4,2 MB jetzt). `expo export` für alle drei Plattformen (eingebettete Medien): Bytecode Android 18,2 → 11,4 MB, iOS 18,0 → 11,2 MB, Dauer 8:28 → 8:18. Geprüft im Web-Export: Thai ↔ Spanisch, Karteikarten, Thai-Clip, Gesprächs-Reiter mit eigener Sprache, App-Sprache Japanisch (Teile in 17 ms nachgeladen).
  - Übersicht und Gesprächs-Reiter laden ihre Sprache erst mit gelesenem Profil; vorher lud ein Spanisch-Profil beim Start Thai mit.
  - `npm run verify:production` prüft, dass alle Sprachdateien eines Exports aus einem Katalogstand stammen und zu `catalog.json` passen.
  - Ein Ladetest brauchte 3,3 GB je Jest-Worker, weil jeder Modulsatz die 19.000 Asset-Einträge neu lud; jetzt 0,4 GB. Die volle Suite mit vielen Workern neben Emulator und Gradle hatte den Rechner zweimal in den Speicherüberlauf getrieben.

- Inhaltskatalog je Lernsprache (Schritt 1 aus `docs/katalog-je-lernsprache-konzept.md`): App-Builds tragen den Inhalt nicht mehr als JS-Modul, sondern je Lernsprache als eingebettete Datei (`assets/catalog/<lang>.catalog`, beim Metro-Start von `scripts/app-catalog-files.cjs` erzeugt, gitignored). Im Bundle bleibt ein kleiner Index (Wort-IDs je Sprache, gelöschte Entwürfe). Beim Start lädt ein Ladetor hinter dem Splash nur die Lernsprache des vorgewählten Ziels; scheitert das (Datei fehlt, kaputt, länger als 10 s), erscheint ein Fehler mit „Erneut versuchen“ statt eines ewigen Splashs.
  - Übersicht, Lern-, Gesprächs- und Fortschritts-Reiter laden ihre Sprache selbst nach; höchstens zwei Lernsprachen bleiben geladen, was ein offener Bildschirm braucht, wird nie entladen. Der Gesprächs-Reiter behält seine eigene Sprachwahl. Die deutschen Bedeutungs-Clips der Karteikarten liegen in jeder Sprachdatei, die sie braucht.
  - Wortzahlen und Fällig-Zahlen ungeladener Sprachen kommen aus dem Index und den gespeicherten Karten, ohne Karten anzulegen. Die Datenpflege im Vokabelspeicher löscht keine Wörter ungeladener Sprachen mehr. Kartenstände bleiben unberührt.
  - Ein Stempel bindet Sprachdateien und Index an genau diese `catalog.json`; passt er nicht, bricht der App-Build ab. `catalog.json`, Studio und Entwicklungsbau (8081) behalten den vollen Katalog.
  - Messwerte stehen beim Eintrag zu Schritt 1b (beide Schritte im selben Emulator-Start gemessen). Messskript `scripts/measure-android-start.sh`.

- Schlanker Inhaltskatalog im App-Build: Jeder Nicht-Entwicklungsbau (`expo export`, EAS-Builds inklusive `testflight` und `production`, Gradle-Release) bekommt `catalog.json` ohne die Daten, die nur Studio, Pipeline und `content:integrity` brauchen (Tonmessung, Digests, Bytezahlen, Prüfzeit und -grund, Anbieter, Modell, Stimme, Bild-Prompts, Clip-Texte). Erhalten bleiben alle Wörter und Dialoge vollständig, Dateinamen, Prüfstatus und Ton-Gate-Status; Auslieferungsregel und Thai-Wiedergabe-Gate arbeiten unverändert. Ein Test vergleicht die App-Sicht von vollem und schlankem echtem Katalog. `catalog.json` selbst und der Entwicklungsbau mit Studio (8081) bleiben vollständig. Umgesetzt im Metro-Worker (`scripts/metro-app-catalog.cjs`), unabhängig von `THAISPEAKER_MEDIA`.
  - Katalog 28,0 → 12,5 Mio. Zeichen. `expo export`: Bytecode Android 24,7 → 18,2 MB, iOS 24,5 → 18,0 MB, Web-JS 34,8 → 19,7 MB.
  - Android-Emulator (API 36, 2 GB RAM, Release-APK mit Sprachpaket-Medien, Median aus 12 Kaltstarts): Start bis erstes Bild 843 → 798 ms, Speicher 275 → 254 MB (PSS), davon JS-Heap 53 → 43 MB. Web: JS-Heap 89 → 68 MB.
  - Die Suche nach Hörclips, Bildern und Dokumenten läuft über einen Index nach Art und ID, der je Katalogstand einmal entsteht (auch nach Studio-Änderungen). Vorher ging jeder Tipp auf „Anhören“ viermal durch alle 26.469 Einträge.

- Lern-Reiter: Die Stufe eines Wortes (Anfänger, Fortgeschritten, Profi) wirkt jetzt im ganzen Lern-Reiter, nicht nur bei den Kapiteln (Nutzerentscheidung). Vorher wären Profi-Wörter aus einem Studio-Lauf Anfängern als neue Karteikarten vorgelegt worden.
  - Neue Karteikarten und alle freien Übungen (Auswahlübungen, Schreiben, Sprechen, „Sag es“, Satz verstehen, Satz wiederholen, Shadowing, Diktat) nehmen nur Wörter der gewählten Stufe. Fällige Wiederholungen schon gelernter Karten bleiben unabhängig von der Stufe fällig; Gelerntes verschwindet nicht. Kapitelübungen üben weiter genau ihre Dialogwörter.
  - Die Heutige Runde nimmt neue Karten nur aus der Stufe. Ihre Mischbereiche üben die Wörter der Kartenrunde, ohne Karten den Stoff der Stufe.
  - Der Stufenschalter gilt jetzt für alle Übungen und bleibt je Lernsprache gespeichert, auch nach einem Neustart (Nutzerentscheidung). Ohne eigene Wahl gilt weiter die Stufe des nächsten offenen Kapitels, auch wenn eine Übung über eine Adresse startet. Unter dem Schalter steht die Wortzahl der Stufe bzw. ein Hinweis, wenn es noch keine Wörter gibt (2 neue Texte in allen 20 Wörterbüchern).
  - Studio: Das Wortschatz-Ziel gilt je Sprache und Stufe (`vocabZiel-<sprache>-<stufe>`). Gezählt wurde schon je Stufe; 2.000 Anfänger-Wörter hätten das Profi-Ziel sonst als erreicht gemeldet. Anfänger behält den alten Schlüssel `vocabZiel-<sprache>`, gesetzte Ziele gelten weiter.
  - Heute sind alle Katalogwörter Anfänger; für sie ändert sich nichts.
- Keine GER-Kürzel mehr sichtbar (Nutzerentscheidung): Sichtbar sind nur noch Anfänger, Fortgeschritten und Profi (mit Einstieg/Aufbau). Der Vertiefungs-Hinweis nennt keine GER-/CEFR-Stufe mehr (20 Sprachen), die Studio-Hinweise zum Dialoglauf sprechen von Stufe und Teil, und die Studio-Fortschrittsanzeige und Fehlerliste zeigen Situationen als „Markt & Einkaufen · Fortgeschritten Einstieg · de_to_th · Variante 3“ statt der internen ID. Intern bleiben A1–C2 als Kennung und als Schwierigkeitsangabe im KI-Auftrag; vorhandene IDs ändern sich nicht.
- Gesprächsthemen für alle Stufen (Nutzerentscheidung): 12 statt 4 Themen, damit Fortgeschritten und Profi nicht nur Markt-, Restaurant-, Weg- und Kennenlern-Szenen bekommen. Neu: Uhrzeit & Termine (A1–B2), Familie & Wohnen (A1–C2), Freizeit & Wetter (A1–B2), Gesundheit & Arzt (A2–C2), Arbeit & Beruf (A2–C2), Behörden & Bank (B1–C2), Meinung & Diskussion (B1–C2), Nachrichten & Gesellschaft (B2–C2).
  - Der Planer plant jedes Thema nur auf seinen Stufen (`TOPICS[].levels`). Der Prompt nennt zu jedem Thema typische Szenen.
  - Studio-Gesprächslauf: Probelauf 59 Situationen je Sprache (Anfänger 16, Fortgeschritten 23, Profi 20) statt 24; der volle Lauf hat 4 Varianten statt 11, also 236 statt 264 je Sprache. Die Hinweistexte rechnen die Zahlen aus dem Plan.
  - Die vorhandenen 28 Dialoge und ihre IDs bleiben gültig; ein Lauf überspringt sie. `content:integrity` zählt fehlende Situationen jetzt gegen den Studio-Plan (alle Stufen, 4 Varianten): 916 statt 996 gegen den alten A1/A2-Plan mit 32 Varianten.
  - Die Pipeline nimmt die Themen aus `TOPICS`. Vorher waren die vier alten Themen fest eingetragen, neue Dialoge wären bei der Übernahme abgelehnt worden. Studio-Helper nach dem Update neu starten.
  - Kapitel sortieren je Niveau nach der neuen Themenreihenfolge; die Themen-Labels stehen in allen 20 Wörterbüchern.

- Lern-Reiter: neues Kapitel 0 „Grundlagen“ vor Kapitel 1, für alle vier Lernsprachen (Anfänger-Stufe, eigene Häkchen und eigener Abschluss).
  - Zahlen 0–20, Zehner, 100, 1000 und zusammengesetzte Beispiele (21 = 20 + 1 …), antippbar zum Anhören, danach eine Runde aus Hör- und Lesefragen. Preise in der Währung des Marktdialogs (Baht, Pfund, Euro). Die Grundwörter stehen als geprüfte Daten in `src/data/numbers.ts` (Wikipedia-Rohtext, abgerufen 18.10.2026); alles darüber wird nach den Regeln der Quelle zusammengesetzt (Thai: เอ็ด für die Eins, ยี่ für die Zwanzig; Spanisch gegen die Quellliste 10–99 abgeglichen). Thai-Umschrift im Paiboon-Stil, durch den Umschrift-Wächter geprüft; die Regeln des Wächters liegen jetzt in `src/lib/content/thai-romanization.ts`.
  - Thai-Schrift: alle 44 Konsonanten nach Klasse mit hergeleitetem Namen (ก gɔɔ gài), danach die vorhandene Klassenübung; Vokalzeichen als Paare kurz/lang mit Beispielwörtern aus dem Katalog (über die Silbenanalyse gefunden); die fünf Töne mit Tonlegende und je einem Beispielwort, das nur mit tongeprüftem Clip abspielt; danach „Töne hören“.
  - Englisch, Spanisch, Deutsch: das ABC mit Buchstabennamen und Lautschrift (`src/data/latin-alphabet.ts`: OED-Namen, ASALE-Namen, deutsche IPA mit Jot/Ypsilon/Zett/Eszett) und eine Buchstabier-Runde mit kurzen Wörtern aus dem Wortschatz — besonders für Thai-Oberflächen.
  - Ohne Clip spricht die Systemstimme mit Quellen-Zeile; ohne Stimme werden Hörfragen zu Lesefragen. 33 neue Texte in allen 20 Wörterbüchern.
  - Fehlende Hörclips (Nutzer, Studio): Thai 42 Zahl-/Preistexte (nur ศูนย์ und ยี่สิบ haben einen Clip) und die 44 Konsonantennamen; Englisch 33, Spanisch 29, Deutsch 29. Zahlwörter bekommen Clips, sobald sie als Wortschatz im Katalog stehen (Thai: „Dialogwörter ohne Eintrag übernehmen“); die Wiedergabe sucht nach Text und findet sie dann von selbst.
- Übung „Konsonantenklassen“ (Thai, auch Schritt 4 von Kapitel 0): Umschrift jetzt im Paiboon-Stil wie in Kapitel 0 (ถ ถุง thɔ̌ɔ thǔng statt RTGS „tho thung“). Die Konsonantensilbe ist hergeleitet, das Merkwort kommt aus dem Katalog-Wortschatz; fehlt es dort (21 von 44, z. B. งู, ช้าง, ธง), steht nur die Silbe.
- Kapitelschritte in neuer Reihenfolge (Nutzerentscheidung): Satz verstehen → Lesetexte → Karteikarten → Grammatik → Schreiben → Satz wiederholen → Rollenspiel. Vorher war die Regel Schritt 1, und Anfänger lasen „fallender Ton“, bevor sie den Dialog kannten. Die Kurzbeschreibung lautet jetzt „Dialog hören → Wörter → Regel → selbst anwenden“ (20 Sprachen).
- TestFlight-Vorbereitung (iPhone ohne Mac, Builds über EAS): Neue Anleitung `docs/testflight.md` für Apple Developer Program, Expo-Konto, `eas build`/`eas submit`, App-Store-Connect-Eintrag, interne und externe Tester, Gerätetest-Checkliste und Android-Tester (APK über `preview`, Google Play intern).
  - Neues EAS-Profil `testflight`: Store-Verteilung mit eingebetteten Medien (≈ 411 MiB), damit die erste TestFlight-Runde ohne veröffentlichte Sprachpakete Ton und Bilder hat. `production` lädt die Medien weiter als Sprachpaket; dafür fehlen noch Paket-Repo in `app.json` und die ersten Releases. Passendes Submit-Profil `testflight`.
  - `app.json`: `ITSAppUsesNonExemptEncryption: false` (nur System-HTTPS), damit App Store Connect nicht bei jedem Build nach der Exportangabe fragt.
  - Mikrofon-Hinweis ohne den Namen „Thai Lernbegleiter“ und nicht mehr nur Deutsch: Grundtext Englisch, übersetzt für Deutsch, Spanisch und Thai (`locales`, `CFBundleAllowMixedLocalizations`). Andere App-Sprachen zeigen den englischen Text. Per Prebuild geprüft: vier `InfoPlist.strings`.
  - Offen (Nutzer): Weg wählen (eingebettet oder Sprachpakete), Apple Developer Program, `eas login`/`eas init`, Apple-Anmeldung beim ersten Build, App-Name.

## 17.10.2026

- Thai-Tonhöhe, Messung und Erzeugung:
  - Messkern: Die Grundfrequenz folgt jetzt einem stetigen Kandidatenpfad (Viterbi wie Praat) statt dem globalen Maximum der Autokorrelation. Vorher sprang die Kurve in 65 % der Clips für einige Fenster auf die halbe Frequenz (มา: 211 → 107 → 216 Hz) und täuschte Täler und „Anstiege“ von bis zu 12 Halbtönen vor; jetzt in 4 %. Die Oktavkorrektur greift nur noch bei echtem Sprung zum Nachbarfenster — vorher klappte sie das tiefe Ende großer Fälle nach oben (กลั้น 242 → 121 Hz). Gilt auch für die Sprechübung.
  - Ton-Gate `f0-syllables-5`: Verschmolzene und sehr kurze Züge gelten als geratene Silbengrenze, ein Fall im Nachlauf der Silbe zählt mit, lange Sätze mit geratener Grenze verwerfen erst ab drei Widersprüchen. Neu gerechnet über alle 3.970 Thai-Clips: 101 jetzt geprüft, 42 nicht mehr prüfbar; geprüft 1.976 → 2.034, ungeprüft ausgeliefert 1.994 → 1.933. Drei Clips sind nach Rückfrage entfernt und werden beim nächsten Audiolauf neu erzeugt: ค้อน und ซ้อม (hoch, gesprochen fallend) und ดอกไม้สวย (ไม้ deutlich unter ดอก).
  - Befund zur Stimme (coral, ohne Anweisung): Einsilbige mittlere Wörter fallen im Median um 5,7 Halbtöne (Microsoft-Referenz 2,6/4,2), mittel und tief enden fast gleich hoch. Deshalb besteht kein mittlerer oder tiefer Einsilber das Gate — das ist die Stimme, nicht die Prüfung.
  - Erzeugung: Thai-Clips gehen mit einer Sprechanweisung an gpt-4o-…-tts (Zitierform, mittlere Töne eben, keine Aussagemelodie; `src/lib/clips/tts-instructions.ts`). Jeder Clip merkt sich die Fassung (`instructionsId: th-ton-1`). Ältere Modelle (tts-1) und andere Sprachen bekommen keine Anweisung. Die Wirkung ist noch ungemessen.
  - Neu `npm run content:tone-report`: Kennzahlen je Stimme × Anweisung (Abfall mittel, Trennschärfe tief/mittel und fallend/mittel) für den Vergleich nach einem Probelauf.
- Nutzertest (Web, 375 px; Deutsch → Thai, Thai → Deutsch, Arabisch), behoben:
  - „Sag es“ und Rollenspiel: Thai-Höflichkeitspartikeln (ครับ, ค่ะ, คะ) zählen beim Vergleich nicht mehr. „ผมมาจากเยอรมนีครับ“ galt gegen das Muster ohne ครับ als falsch, obwohl die App ครับ als Pflicht lehrt. คะ in Wörtern (คะแนน) bleibt Inhalt.
  - Heutige Runde: Die Hörfragen haben „Noch einmal anhören“. Nach der Wahl ist die richtige Antwort grün und eine falsche rot markiert, mit „✓ Richtig“/„✗ Nicht ganz“ und dem Ton („Ton: Hoch“); vorher wurde jede Wahl blau markiert und der Ton nicht genannt. Satz bilden ebenso, die Umschrift auf der markierten Antwort ist lesbar. Das Diktat zeigt Lösung, Umschrift und Bedeutung. Alle drei warten auf „Weiter“ statt nach 0,9 bzw. 1,6 s weiterzuspringen.
  - „Antwort sprechen“: Scheitert die Spracherkennung (Mikrofon gesperrt, kein Netz, nichts verstanden), steht jetzt ein Satz dazu da; vorher sprang der Knopf stumm zurück. Ein Hinweis sagt, dass der Browser den Ton dafür an seinen Anbieter senden kann (Chrome: Google).
  - Karteikarten: „Nochmal“-Karten kommen am Ende derselben Runde noch einmal („Wiederholung aus dieser Runde“), ohne FSRS ein zweites Mal fortzuschreiben. „Erneut prüfen“ setzt die Zähler zurück und zeigt „Nichts fällig“, statt denselben Abschluss zu wiederholen. Nach dem Aufdecken scrollt die Seite zu den Bewertungsknöpfen.
  - Schreiben: Der Abschlusstext nannte in allen 20 Sprachen den internen Verweis „(AE-40)“ und „Kartenzustand fortschreiben“; jetzt „… bestimmt dein Ergebnis, wann die Wörter wiederkommen.“
  - Kapitel: Schritt 1 übt die Regel der Szene (Höflichkeitspartikeln, Zählwörter, Ton herleiten bei ไกล/ใกล้, Perfekt, Artikel/Kasus) statt das Rollenspiel aus Schritt 7 zu wiederholen. Geöffnete Schritte tragen ein Häkchen (auf dem Gerät gemerkt). In jeder Übung führt „Weiter: n. Schritt“ zum nächsten Schritt; Kopfzeile kompakter. Die vermeintlich doppelten Kapitel sind die A1- und A2-Fassung eines Themas: Kapitel und Gespräche zeigen jetzt „Anfänger · Einstieg“ bzw. „· Aufbau“ (10 neue Texte in allen 20 Sprachen).
  - Offen (Entscheidung Nutzer): „Töne hören“ fragt nie mittel/tief ab, weil das Ton-Gate einsilbige Clips dieser Töne nicht bestätigen kann.
- Mikrofon (Emulator-Test Android 16): Der System-Dialog „Aufnahme erlauben?“ pausiert die App kurz (iOS: „inactive“). Der Satz-Runner wertete das als Unterbrechung und verwarf die erste Aufnahme jedes neuen Nutzers samt Vorbereitungszeit. Während der Mikrofon-Abfrage zählt ein AppState-Wechsel jetzt nicht mehr; Aufnahme, 12-Sekunden-Fenster und lokale Auswertung liefen im Emulator durch. Die App selbst lief dort erstmals vollständig (Debug-Build über Metro).
- ไหม in Sätzen jetzt einheitlich „mái“ wie gesprochen (49 Beispielsätze, 5 Dialogzeilen, B1-Vertiefung); der Wörterbucheintrag ไหม und ใช่ไหม/สบายดีไหม bleiben schriftgemäß „mǎi“, Seide (ผ้าไหม, ไหมขัดฟัน, ไหมพรม) ohnehin. Ton-Gate der 70 ไหม-Clips neu gerechnet: 11 jetzt geprüft, 4 nicht mehr prüfbar, kein Verwurf; ungeprüfte Thai-Clips 2.001 → 1.994.
- „Satz verstehen“, „Satz wiederholen“, Shadowing und das eigenständige Diktat ziehen ohne Kapitel aus dem Grundwortschatz (die 400 ersten Wörter in Erzeugungsreihenfolge) statt aus allen 2.000 Sätzen. Die Heutige Runde und Kapitel nutzen weiter ihre eigenen Wörter.
- Pluralformen auch für ar (one/two/few/many), ur, hi, mr, te, ta; ta „Silbenkerne“ war „மந்திரக்கருகள்“, hi „स्वरक“.
- Studio: Der Prüfbericht fragt vor „Neu erzeugen“ nicht mehr mit Kostenangabe nach (Regel „keine Kostendialoge“). Neuer Knopf „Dialogwörter ohne Eintrag übernehmen“ in der Wortschatz-Karte (Thai): schreibt die 55 Dialogwörter ohne Wortschatzeintrag (Zahlen, บาท, คะ, ชื่อ, ประเทศ, ไหน, จาก …) als Pflichtwörter ins Thema; der Lauf selbst startet wie immer von Hand.
- Aufgeräumt (Modulgraph, Referenzsuche je Export, `tsc --noUnusedLocals`, ESLint): nichts davon war in der App erreichbar.
  - Tote Funktionen und Konstanten entfernt, u. a. `loadSituation`/`clearSituations`, `retrievabilityPercent`, `DRILL_PROMPTS`, `pairLabel`, `isPackManifest`, `packAssetUri`, `clipLanguageOf`, `packInstallState`, `latestVersion` und nie aufgerufene Test-Rücksetzer. Nur noch von Tests genutzte Altteile ebenso: Monatsnamen-Tabelle (der Fortschritt nutzt längst `Intl`), `LERNZIELE`, `DIRECTIONS`, `SPEAKING_PRIVACY_NOTICE`, die Einzel-Kreuzprüfung neben der Paket-Kreuzprüfung (Tests laufen jetzt über `pruefeVocabKreuzBatch`).
  - Sprachmodell: Alias-Namen aus der Paarmatrix-Zeit (`TARGET_LANGUAGES`, `BRIDGE_LOCALES`, `TargetLanguage`, `TargetDirection`, `TargetVocabEntry`, `pairLanguageOf`, `languageOfDirection`, `languageOfTargetDirection`, `pairsFor`, `producesTargetLanguage`) durch die eigentlichen Namen ersetzt; Kopfkommentar ohne Französisch und 20-Paare-Stand.
  - 17 unbenutzte Texte aus allen 20 Wörterbüchern (alter Lernpfad-Satzbau `path.*`, `feature.*`, `texts.note`, `roleplay.summary`, `chapter.all`, `skill.schreiben` …), drei leere Abschnittsüberschriften.
  - Expo-Vorlage: `AnimatedIcon` (nativ und Web) mit CSS-Modul und `logo-glow.png`, ungenutzte Bilder (react-logo, expo-badge, tutorial-web, tabIcons) und die Abhängigkeit `expo-web-browser` samt Plugin.
  - Kleinkram: ungenutzte Importe und Variablen, doppelte Importe, ein Import mitten in `manifest.ts`; ESLint ignoriert das erzeugte `scripts/tone-analysis.js` und erlaubt Node-Skripten dynamische `process.env`-Zugriffe. Ein Brücken-Test prüfte seinen Fall nicht (Variable ungenutzt), jetzt schon.
  - Offen gelassen: 20 Meldungen `react-hooks/set-state-in-effect` und 4 `react-hooks/refs` (React-Compiler-Regeln, Ladeeffekte mit Zurücksetzen); ein Umbau ändert Verhalten und gehört in eine eigene Runde.

## 16.10.2026

- Linux-Mint-Einrichtung: Node 24 (nvm), JDK 17, Android SDK 36/NDK 27.1 und Emulator im Benutzerkonto; Debug-APK gebaut und im Emulator installiert. Die Windows-Kopie brachte 190 Dateien mit CRLF; zurück auf LF, neue `.gitattributes` erzwingt LF.
- Durchlauf Deutsch → Thai und Thai → Deutsch (Web): Karteikarten, Schreiben, Töne hören, Satz verstehen, Diktat, Ton herleiten, Lesetexte, Sag es, Grammatik, Kapitel-Rollenspiel, Gespräch. Behoben:
  - Grammatikübungen mit gelöstem Beispiel zählten das Beispiel mit („Aufgabe 2 von 5“ als erste Aufgabe, Ergebnis „von 4“).
  - Thai-Lautschrift der Vokale เ-ือ, เ-ือย, เ-ือะ: /ɯa/ statt /ɪa/.
  - Schreiben: Substantive verlangen den Artikel jetzt wirklich („Haus“ galt als „genau richtig“, entgegen Auftrag und Abnahmekriterium 14). Ein großgeschriebener Satzanfang („Oder“, „Das Haus“) und kleingeschriebene Grußformeln („hallo“) gelten als richtig. Die Groß-/Kleinschreibungs-Meldung passt zum Wort (Nomen, groß, klein); vorher hieß es auch beim Englischlernen „im Deutschen werden Substantive großgeschrieben“.
  - Enter prüft in Diktat, „Sag es“, Rollenspiel und dem Diktat der Heutigen Runde, statt eine Zeile einzufügen; leeres Diktat lässt sich nicht mehr prüfen.
  - Perfekt-Übung: Verben mit beiden Hilfsverben (reiten, sitzen/stehen/liegen, brechen, ziehen, treten …) bieten die andere Form nicht mehr als falsche Antwort an; die Erklärung nennt sie als „auch richtig“.
  - Pluralformen in Texten: `{{count, plural, one {…} other {…}}}` über `Intl.PluralRules` („1 Wort“, „1 Tag Lernprotokoll“, russisch 1 слово/3 слова/5 слов); de, en, es, fr, pt, ru für Wortzahlen, Situationen, Silbenkerne, Kapitel und Datensicherung. Der Wörterbuch-Generator kennt die Blöcke.
  - Datensicherung: Fehlermeldungen in allen 20 Sprachen statt fest deutsch; „Übernommen: … (Sicherung vom …)“ klebte in 16 Sprachen ohne Leerzeichen zusammen.
  - Wörterbücher: „Artikel“ als Zeitungsartikel übersetzt (ar, bn, hi, mr, ta, tr, ur; ta sogar „Lehrer“); „schon ist nicht schön“ wörtlich übersetzt (pt, bn, ar, te, ur, hi, ta, ja, mr, tr, ko „우음“); pt „im Portugiesischen werden Substantive großgeschrieben“; ru „Тонкий знак“ und „Дифтоны“; ko/te/mr Akzent-Meldung verdreht; id viermal unübersetzt „Sicherung“; tr fragte „Willst du diesen Schritt überspringen?“ statt „fortfahren?“; ta nannte die Sicherung „Schutz“; te „బాకప్“ → „బ్యాకప్“; ar Startseiten-Untertitel umgangssprachlich.
  - Schreiben: Der Knopf zur Zeichentafel hieß „Antwort eingeben · +“, jetzt „Zeichen einfügen · +“.
  - Lern-Reiter: Der zuletzt geöffnete Lernbereich bleibt nach einer Übung aufgeklappt.
  - Katalog: Plural „die Obst“, „die Müll“, „die Zimt“, „die Hackfleisch“ usw. (11 Nomen) → „—“, „das Wasser“ ohne „die Wässer“; ห้อง einheitlich hɔ̂ng (vorher 15× hɔ̂ɔng); B1-Vertiefung dâi → dâai, ไหม dort mǎi wie überwiegend im Katalog. Thai-Bedeutungen ohne ขอรับ in Frauensätzen; „สี่แผงห้าสิบเซนต์“ → „สี่ยูโรห้าสิบเซนต์“. Keine Audioänderung: Clips hängen am Thai-Text. ไหม bleibt im Katalog gemischt (67× mǎi, 9× mái): Das Ton-Gate liest den Sollton von Sätzen aus der Umschrift, die Clips sprechen mái, und mit mǎi kippten drei Clips in der Integritätsprüfung („geprüft“ → „nicht prüfbar“). Eine Vereinheitlichung braucht eine Entscheidung (mái wie gesprochen oder mǎi wie geschrieben) und eine neue Tonprüfung der betroffenen Clips.
  - Studio: Der „schlaue Export“ verglich lokale Clips mit der komprimierten Stage-Fassung und lud deshalb jeden Clip bei jedem Lauf neu hoch; jetzt ohne `format`/`byteSize`/`blobKey`, mit Originalgröße, auch gegen den Katalog. „Neu erzeugen“ im Prüfbericht übersprang den vorhandenen Clip; jetzt überschreibt der Lauf ihn.
- Offen: siehe 17.10.2026 (dort erledigt bis auf den Wortschatzlauf für die fehlenden Thai-Grundwörter).

## 08.10.2026

- Sprachpakete fertig verdrahtet: Store-Builds (`production`, neues `rc-ios-packs`) betten keine Hörclips und Bilder mehr ein (`THAISPEAKER_MEDIA=packs`, App-Bundle ≈ 21 MB statt ≈ 410 MB). In der Übersicht steht dann je Lernsprache „Laden · Größe“ mit Fortschritt statt „Lernen“, unter Einstellungen → Sprachpakete Laden, Aktualisieren und Entfernen (15 neue Texte in allen 20 Sprachen). `pack:publish` lud bisher nur die Zip unter falschem Namen hoch und hätte jeden Download scheitern lassen; jetzt Zip und Manifest mit den Namen, die die App erwartet, ins Repo aus `app.json`. `pack:build -- --lang all` baut alle vier Sprachen. Offen: öffentliches Paket-Repo eintragen, erste Pakete hochladen, Download auf dem Gerät testen.
- Aufgeräumt: drei verwaiste Vorlagen-Komponenten, `developer-content`, sieben ungenutzte Exporte, drei erledigte Einmal-Skripte (fill-english-verb, fill-exercise-data, repair-audit-2026-10-04) samt nur von ihnen genutzter Verbtabelle, der Ordner `content/` mit alten Laufberichten, der überholte RC-Bericht vom 21.09., das Audit Lernwirksamkeit und die Expo-Vorlagenlizenz entfernt. `@expo/ui` und `expo-glass-effect` aus den direkten Abhängigkeiten genommen, `globals` und `@types/node` ergänzt. Neues `npm run test:scripts` führt alle 74 Skript-Tests aus (11 liefen vorher nie). README und `docs/PIPELINE.md` neu geschrieben (keine Prüfung, kein Kostendialog, 512 MiB, aktuelle Befehle). Lokal rund 3,8 GB Arbeitsreste in den Papierkorb (alte Prüfbuilds, ComfyUI-Installationsarchiv, Sicherungen, Logs).
- Goethe-Prüfung komplett entfernt (Nutzerentscheidung): Eintrag im Lern-Reiter, Route `/exam`, Aufgabenmodule, Thai-Hilfen, Prüfungsspeicher, Inhaltsart `exam` in Katalog-Pipeline und Studio, 13 geplante deutsche Prüfungs-Hörclips (keiner war erzeugt) und die Prüfungstexte aller 20 Wörterbücher. Musterlösung im Rollenspiel und „Sag es“ bleiben, ihre Texte heißen jetzt `answer.modelTitle`/`answer.listenModel`. Gesicherte Lernstände sind nicht betroffen.
- Komplett-Durchlauf als Deutscher (Thai), Thailänder (Deutsch) und Spanier (Deutsch, Thai) mit frischen Testdaten: Lernpfad mit allen 7 Lektionsschritten, Heutige Runde, alle Übungsformen, Goethe, Gespräch, Fortschritt, Datensicherung. Behoben: Sprachzeilen der Übersicht überlappten auf 375 px („20 fällig“ unter „Lernen“); eine neue Thai-Oberfläche wählte Thai als Lernziel vor (jetzt die erste Fremdsprache); Grammatik-Beispiele ohne Thai-Umschrift; Prüfen ohne Eingabe in Rollenspiel („Andere Formulierung“) und „Sag es“ (keine Reaktion) jetzt gesperrt; „Gut"-Anführungszeichen in 8 Wörterbüchern; Übersetzungen „Die sind sehr süß!“ und „bahts“; Vertiefungs-Umschrift (rian statt riian, dtɔɔn, sà-nə̌ə). Web-Speicher fällt auf localStorage zurück, wenn IndexedDB nicht öffnet.
- Offen aus dem Durchlauf: Mikrofon/Aufnahme nur am Gerät prüfbar; Goethe-Hörtexte laufen über die Systemstimme; Goethe-Formular ist Ankreuzen statt Schreiben; Stammformen mit sein/haben (ist gestanden) gelten als falsch; Thai-Wortgrenzen in Lesetexten teils grob.
- „Ton herleiten“ zeigt in der Frage nur noch die Thai-Schrift; die Umschrift mit Tonzeichen verriet die Lösung und steht jetzt in der Auflösung. Thai-Oberfläche ohne Ziel „Thai (von Deutsch)“, auch im Gesprächs-Reiter: Die Bedeutung war dort identisch mit dem Thai-Text. Die App-Sprache ist damit überall kein Lernziel; ein gemerktes de_to_th fällt auf das erste Ziel zurück, Karten bleiben gespeichert. Baustein `goal.fromSource` aus allen 20 Wörterbüchern entfernt.

## 04.10.2026

- Inhalte korrigiert: Thai-Umschrift vereinheitlicht (Paiboon-Stil der Dialoge). 524 Vokabeln, 990 Beispielsätze und Dialogzeilen bereinigt: fehlende Behauchung (kǎo→khǎo, tîi→thîi), k/t/p für g/dt/bp, ae/ue/oe/aw-Schreibungen, falsche Tonzeichen und 23 falsch hinterlegte Töne (z. B. ต้อนรับ dtɔ̂ɔn, แตะ dtɛ̀, เผื่อ phʉ̀a, นี้ níi), Fremdzeichen (griech. ε, æ, Breve). Längen vereinheitlicht (ได้ dâai, น้ำ nám, เช้า cháo). Abgleich gegen die Thai-Schrift mit tltk, Tonfälle von Hand entschieden. Handdaten (Partikel-, Zählwort-, Vertiefungstexte) ebenso; Kommentar zu ค่ะ/คะ-Tönen korrigiert. Deutsche Pluralangaben einheitlich „die …“ bzw. „—“.
- Lautschrift-Anzeige: Deutsch und Englisch einheitlich /…/ (89 deutsche Einträge standen in [ ]). 497 deutsche Pseudo-Umschriften („Tas-se“, „dahs DOOSH-gehl“) und 26 spanische („pyel“, „PLAN“) werden nicht mehr gezeigt; echte IPA fehlt damit für 724 deutsche Wörter (offen, braucht einen Inhaltslauf — gruut war mit 66/150 Treffern ungeeignet). Ton-Gate für die 25 Clips der umgestellten Töne neu berechnet: 8 Prüfvermerke aktualisiert, der Clip คว้าน fiel mit dem korrekten Sollton (hoch) durch, weil coral fallend spricht. Nach der Satz-Umschrift-Korrektur alle 2.233 betroffenen Thai-Clips neu geprüft: 10 Statuswechsel, drei Satzclips (สวัสดีค่ะ, เหนื่อยมาก, คนเยอะมาก) sprechen das fallende ค่ะ/มาก nicht fallend. Diese vier Clips sind aus dem Katalog genommen; der nächste Audiolauf erzeugt sie neu. `check.cjs` erkennt jetzt den redaktionellen Bildvermerk (4 handgeprüfte Bilder meldeten „Prüfung fehlt“); solche Bilder ersetzt auch der neue Prompt-Austausch nicht. Zwei verwaiste, bereits ersetzte Fehlbilder mit prune-orphans entfernt.
- Mehrdeutige Vorderseiten (gehen = ir/caminar, ไม่ = nein/nicht): Karte zeigt „Mehrere Wörter passen – gesucht: pe… (3)“; die Schreibübung akzeptiert Synonyme aus dem ganzen Wortschatz statt nur aus dem Kapitelpool.
- Fehler: Artikelübung fragte bei 939 von 986 deutschen Nomen die Erklärung („___ Trinkgefäß mit Henkel“ statt „___ Tasse“), Stammformen ebenso („sich zu Fuß fortbewegen“ statt „gehen“). Doppelter Artikel bei Wörtern mit Artikel im Stichwort verhindert. „Systemsprache“-Zeile nur noch, wenn die App-Sprache ihr folgt. Aufnahmehinweis nicht mehr im reinen Hörverstehen. Gleichnamige Kapitel als Variante gekennzeichnet.
- Lernen und Gespräch: Stufenschalter Anfänger · Fortgeschritten · Profi (vorher „Erfahren“) mit Anzahl je Stufe, Kapitel je Stufe nummeriert, leere Stufen mit Hinweis; B1-Vertiefung unter „Fortgeschritten“. Studio-Gesprächslauf erzeugt alle Niveaus A1–C2 (Probelauf 24, voll 264 je Sprache); Lesetext-Schwellen für B/C ergänzt. Kein Lauf gestartet.

- Browser-Durchlauf (Thai/Englisch/Spanisch, Deutsch mit Thai-Oberfläche): Karteikarten zeigten unter dem neuen Bild noch das Bild der vorigen Karte (expo-image-Überblendung; sichtbar, solange das neue lädt). Bild jetzt an die Vokabel gebunden und je Karte neu aufgebaut. Deutsche und spanische Nomen stehen auf Karten jetzt mit Artikel und Plural („die Familie“, Plural „die Familien“); die Schreibübung verlangte den Artikel bereits, die Karte zeigte ihn nie. Metro-Start in `.claude/launch.json` mit 8 GB Heap (4 GB lief beim großen Katalog voll).

- Ursache der falschen Kartenbilder behoben: Alle 3.825 FLUX-Bilder entstanden aus dem Ersatz-Prompt „depiction of <deutsche Bedeutung> (<Zielwort>)“ (z. B. „Bett (เตียง)“ → Gesicht). KI-Vokabeln bekommen jetzt ein englisches Motiv je Wortart (Ding/Szene, Handlung mit Personen, Eigenschaft an einem Gegenstand), ohne Anführungszeichen, weil FLUX zitierte Wörter als Schrift malt. Der Rahmen verlangt nicht mehr „one single subject“. Bilder mit veraltetem Prompt oder gesperrtem Hash gelten im Bildlauf als fehlend und werden beim nächsten lokalen Lauf ersetzt (≈3 s/Bild, ganzer Bestand ≈3,5 h). Die 61 als ungeeignet befundenen Motive sind nach Dateihash gesperrt. Lokaler Probelauf mit 8 Fehlwörtern (nicht übernommen): Bett, Wörterbuch, Pinsel, umarmen, Stau jetzt passend; Rechnung, Ausgang, rau bleiben schwach. Kein Lauf gestartet.

- Erneute Karteikarten-Bildprüfung: 3.825 Zuordnungen technisch ohne Fehler, 80 Browserkarten mit 28 geladenen Bildern. In 256 Motivvorschauen 61 weitere ungeeignete und 50 unklare/unvollständige Motive dokumentiert; noch keine zusätzlichen Bildänderungen. Befunde: `docs/karteikarten-bildpruefung-2026-10-04.md`.

- Fehler aus dem Endnutzer-Durchlauf behoben: Web-Daten mit Sicherung von localStorage nach IndexedDB übernehmen, fehlgeschlagene Kartenbewertungen erneut ermöglichen, Kapitel-Plurale erkennen und konkrete Wörter vor der 20er-Grenze priorisieren. Apfel/manzana im Katalog ergänzt; falsche Thai-Geld-/Krugmotive durch geprüfte vorhandene Bilder ersetzt, neun weitere Fehlmotive nach Dateihash im Lernbereich ausgeblendet. Mehrdeutiges Sie/sie und nominales help im verbalen Kontext ohne irreführenden Wortlink; vollständige Satzübersetzungen bleiben erreichbar. B1 zeigt ohne geprüften Clip den Lesetext, bei fehlender Audioausgabe keine toten Hörbuttons. Keine neue KI-Erzeugung. Nachprüfung und Grenzen: `docs/endnutzer-audit-2026-10-04.md`.

- Studio übernimmt Bilder, Dialoge, Vokabeln und Audio einzeln automatisch nach den bestehenden Prüfungen. Die Übernahme kann mit der nächsten Generierung überlappen; Medien und Live-Katalog werden sofort verfügbar. Build-Dateien werden erst am Laufende aktualisiert. Dauerhafte Sicherung und automatische Wiederherstellung bei Browser-Abbruch/Helper-Neustart; keine erneute Prüfung des gesamten Altbestands. Neue Studio-Medien umgehen die Browser-Speicherquote, Anbieter bleiben unverändert.

- Bilder können gezielt über `imageIds` in den Katalog übernommen werden; andere Stage-Entwürfe bleiben erhalten. `learningStage` ist auch im Exportvertrag für Vokabeln zugelassen.

- Lokale Textmodelle und drei Lernstufen nach beendetem Bildlauf aktiviert; Qwen/Gemma mit echten Vokabel- und Dialogproben geprüft. Windows-PowerShell-Preset ohne UTF-8-BOM korrigiert. Audio sowie vorhandene Bildentwürfe unverändert; Testinhalte nicht veröffentlicht.

Alle nennenswerten Änderungen an ThaiSpeaker (Lernbegleiter). Neueste oben.
Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/).
Die ausführliche Entwicklungsgeschichte bis zum 25.09.2026 steht in
[`docs/arbeitsverlauf-bis-2026-09-25.md`](docs/arbeitsverlauf-bis-2026-09-25.md).

## [Unveröffentlicht] – 03.10.2026

### Lokale Textanbieter und verständliche Lernstufen — separat vorbereitet

- Qwen3.5-9B Q5_K_M und Gemma 4 12B IT Q4_K_M als zusätzliche lokale Anbieter für Wortschatz, Prüfung und Gespräche. Loopback-Helper, begrenzte JSON-Ausgaben und Fehler bei falschem Modell/abgeschnittener Antwort; keine Cloud-Ausweichlogik. Setup mit geprüften Modelldateien und Start mit höchstens einem geladenen Textmodell. Audio unverändert.
- Anfänger, Erfahren und Profi in allen 20 App-Sprachen, mit interner A/B/C-Zuordnung. Vokabeln tragen die neue Gruppe; Ziele zählen gruppenweise. Gesprächspläne und Prompts passen zur Gruppe. Kapitel, Dialoge, Lesetexte und Vertiefung zeigen verständliche Namen. Alte Inhalte/IDs bleiben kompatibel; offizielle Goethe-Namen unverändert, B2 weiter zuletzt.
- Während des aktiven Bildlaufs ausschließlich im separaten Worktree vorbereitet. Aktivierung und echte Modellproben erst nach dem Bildlauf; keine Änderung am laufenden App-/Helper-Prozess.

### Endnutzerkorrekturen und lokale Bilder

- Lokale Bildgenerierung beschleunigt: ComfyUI verwaltet den Bild-Prompt-Encoder auf GPU mit Speicher-Auslagerung; 768×768 statt 1024×1024 vor der unveränderten 512-WebP-Ausgabe. Nur lokal entfällt die 800-ms-Pause; fertige Aufträge werden alle 250 ms abgeholt. Gemessene Motivproben etwa 3 s statt 14 s; Text- und Audiogenerierung unverändert.
- Lesequiz zeigt Umschrift ausschließlich bei Thai, auch in Sprecherfragen und Auswahlantworten. Kapitel zeigen ihre sieben Übungsschritte ohne doppelte Beispiele und Regeln oberhalb der Übungen.
- Rollenspiel hält getippte und erkannte Antworten beim Mustervergleich und der Selbsteinschätzung sichtbar; Beschriftung in allen 20 App-Sprachen.
- B1-Verständnisfragen zählen im Tagesfortschritt, ohne FSRS-Wiederholung oder Bewertung freier Antworten. Doppelte Weiter-Klicks zählen nicht doppelt. App-Informationen nennen alle vier Lernsprachen aus der zentralen Liste.
- ComfyUI als Bildanbieter ohne Schlüssel, mit lokalem FLUX.2 klein 4B distilled FP8, CPU-Textencoder und kompakten 512×512-WebP-Karten. Kein Cloud-Fallback. Lokale Bildläufe exportieren ausschließlich Bildentwürfe in den Stage; der bestehende, übergroße Stage wird nicht automatisch veröffentlicht. Text- und Audioauswahl bleiben unverändert.
- Drei lokale Motivproben und zwei einzelne Studio-Läufe ausgeführt; Start- und Probeskript sowie Einrichtung unter `docs/lokale-bilder.md`. Goethe B2 bleibt ausdrücklich zurückgestellt.

## [Unveröffentlicht] – 30.09.2026

### Lernen und iPhone-Kandidat

- Geführte Kapitel verwenden ausschließlich passende Szenenwörter (bis zu 20). Grammatik erklärt die tatsächlichen Regeln der Szene mit übersetzten Beispielen und führt anschließend ins Rollenspiel. Kapiteltexte sind ohne vorgeschaltete Karteikarten-Sperre lesbar.
- Karteikarten und Satzübungen verwenden vollständig gelieferte Dialogübersetzungen statt einzelner Wortbedeutungen als Satzübersetzung. Nicht übersetzte fremdsprachige Beispielsätze werden ausgeblendet. Thai behält Schrift und Umschrift; lateinische Dialoge zeigen keine irreführende Pseudo-Umschrift.
- Schreiben bietet eine Muster- und Zeichenhilfe; unterstützte Antworten schreiben keine FSRS-Wiederholung. Vollständig übersprungene Tagesrunden behaupten keine gespeicherten Wiederholungen.
- Rollenspiele akzeptieren ausdrücklich geprüfte deutsche Namensvarianten und die englische Kurzantwort „Yes, my name is …“. Andere Formulierungen erhalten einen neutralen Vergleich mit dem Muster und können selbst eingeschätzt werden.
- Goethe-Anweisungen, Lösungserklärungen und freie Aufgaben unterstützen Thai; deutsche Prüfungsstimuli bleiben deutsch. Teilübersichten haben thailändische und englische Lernhilfen.
- B1 zeigt bei fehlenden gebündelten Clips unmittelbar den Lesetext und kennzeichnet die optionale Systemstimme. Geprüfte B1-Hörclips bleiben offen.
- Neue Lernhilfen sind in allen 20 Oberflächensprachen vorhanden. Pluralbeschriftungen und das Audio-nicht-verfügbar-Label verwenden Übersetzungsschlüssel.
- Expo-SDK-57-Pakete wurden auf kompatible Patchstände aktualisiert; der hohe npm-Audit-Befund wurde durch ein kompatibles Dependency-Update beseitigt. 15 moderate Befunde bleiben offen.
- Lokale Produktionsprüfung für iOS, Android und Web; Freigabestatus und offene Geräte-, Inhalts- und Signierungsschritte stehen in `docs/release-candidate-2026-09-30.md`.

## [Unveröffentlicht] – 29.09.2026

### Lernen

- Das Lesequiz setzt die Auswahl bei jeder neuen Frage zurück. Thai-Worthilfen markieren nur noch Treffer an Wortgrenzen; zufällige Teiltreffer in Namen und längeren Wörtern verschwinden.
- Das Rollenspiel zählt getippte und gesprochene eigene Zeilen neutral als „Eigene Zeilen“.
- Die geführten Thai-Kapitel wechseln bei Markt- und Unterwegs-Szenen die Grammatikübung; die Höflichkeitspartikel-Runde umfasst fünf statt zehn gleichartige Fragen.
- Die Tagesrunde nutzt für Hören, Satzbildung, Diktat und Shadowing vorrangig die Wörter ihrer Karten. Shadowing bietet einen sichtbaren Knopf zum erneuten Hören.
- „Sag es“ zieht Sätze zuerst aus begonnenen und häufigen Wörtern statt zufällig aus dem gesamten Satzbestand.
- „Sag es“ zeigt nach der letzten Antwort wieder den echten Rundenabschluss statt „Kein Wortmaterial“. Übersprungene Nachsprech-Sätze werden nicht mehr als bearbeitet gezählt.

## [Unveröffentlicht] – 28.09.2026

### Lernen

- Thai-Wörter, Sätze und Antwortmöglichkeiten zeigen in den Lernübungen die vorhandene Umschrift mit Tonzeichen direkt unter der Thai-Schrift; das gilt auch für Karteikarten, Satz- und Grammatikübungen, Lesefragen, Tagesrunde und die neue B1-Einheit. Verdeckte Lösungen in Hör- und Schreibaufgaben bleiben bis zur Auswertung verdeckt. Die Umschrift der neuen B1-Texte ist neu ergänzt und benötigt wie die Texte noch eine unabhängige Sprachprüfung.
- Die App-Sprachwahl in den Einstellungen zeigt neben jedem Eigennamen auch den englischen Sprachnamen. Übersetzungen innerhalb der Aufgaben bleiben unverändert.
- Je eine erste B1-Vertiefung ist für Thai, Englisch, Spanisch und Deutsch verfügbar: längerer Text in drei Abschnitten, Hörversuch ohne eingeblendeten Text, drei Verständnisfragen, anschließendes Lesen, freie Schreibaufgabe und mündliche Antwort. Das Zielniveau ist eine Übungsorientierung und keine GER-Zertifizierung; die neuen Texte benötigen noch eine unabhängige Sprachprüfung.
- Freie Antworten bleiben lokal auf dem Gerät. Die App zeigt eine Beispielantwort und Kriterien zur Selbstprüfung, vergibt dafür aber keine vorgetäuschte automatische Punktzahl. Die Hörfunktion verwendet nur eine verfügbare Systemstimme; ohne Stimme erscheint der jeweilige Abschnitt als Text. Für diese neuen Texte sind noch keine geprüften Audioclips gebündelt.
- Eine fehlerhafte Formulierung im bestehenden deutschen B1-Lesetext wurde korrigiert.

## [Unveröffentlicht] – 27.09.2026

### Lernen

- Der Lernpfad zeigt echte A1/A2-Kapitel aus den mitgelieferten Dialogsituationen. Das nächste offene Kapitel wird hervorgehoben; jedes Kapitel bietet einen thematischen Dialog, bis zu 20 passende Karteikarten, Sätze zum Hören und Nachsprechen, Lesen, Schreiben, Grammatik und Rollenspiel. Der manuelle Kapitelabschluss wird lokal pro Lernrichtung gespeichert. Fehlende Themen werden nicht als fertige Kapitel angezeigt.
- Der Lern-Reiter öffnet jetzt eine ruhige Startseite mit einer Satzbau-Erklärung und einer geführten Folge aus Grammatik, Wortschatz, Hören, Lesen, Schreiben und Sprechen. Die Beispielwörter passen zur gewählten Lernsprache.
- Wortschatz, Hören, Lesen & Schreiben, Sprechen und Grammatik stehen in eigenen, aufklappbaren Zeilen statt in einer gemeinsamen Chip-Leiste. Alle bisherigen Übungen bleiben erreichbar.
- Eine Karteikartenrunde enthält höchstens 20 Wörter; bei genügend Stoff werden bis zu 20 neue Karten zugelassen, fällige Wiederholungen zuerst. Danach kann man schreibgeeignete Wörter aus derselben Runde eintippen. Die tägliche gemischte Runde bleibt erreichbar.
- Hörverständnis, Shadowing und Satzwiederholung enden nach acht Sätzen statt den gesamten Satzbestand als eine Runde anzuzeigen.
- Neue Texte für die Lernübersicht sind in allen 20 Oberflächensprachen enthalten.

## [Unveröffentlicht] – 26.09.2026

Ergebnis einer Testrunde über mehrere App-Sprachen (Deutsch, Englisch, Thai,
Arabisch, Urdu) plus drei Code-Prüfungen durch KI-Agenten.

### Lernen – behoben

- **Neue Karteikarten kommen in Häufigkeitsreihenfolge.** Vorher entschied die
  Speicherreihenfolge, Anfänger bekamen „Zehennagel“ vor „Hallo“.
- **Lesetexte schalten sich wieder frei.** Maßgeblich ist jetzt der gesamte
  Wortschatzstand der Sprache (A1 ab 20, A2 ab 50 begonnenen Karten). Vorher
  zählten nur die Wörter der jeweiligen Szene, und die Texte blieben praktisch
  für immer gesperrt.
- **Lesetexte: angetippte Wörter** zeigen ihre Bedeutung in der App-Sprache
  (vorher immer Deutsch) und werden nur noch gegen den Wortschatz der
  Lernsprache gesucht.
- **Schreiben: Synonyme zählen als richtig.** Wer „easy“ statt „simple“ tippt
  (beides „einfach“), bekommt kein „Nochmal“ mehr.
- **Englisch-Übungen ohne feste deutsche Texte.** „Gleiche Schreibung, anderer
  Laut“, „Wort hören“, „Unregelmäßige Verben“ und „Dritte Form“ zeigen
  Bedeutung und Erklärung in der App-Sprache. Neue Übersetzungen in allen
  20 Sprachen.
- **„Wort hören“ verrät die Antwort nicht mehr.** Die Lautschrift an jeder
  Antwortoption ist weg; sie steht erst in der Auflösung.
- **Ohne Mikrofon geht es weiter.** „Sprechen“, „Shadowing“ und „Satz
  wiederholen“ haben immer einen Weiter-Knopf. Vorher hing man ohne
  Mikrofonfreigabe beim ersten Wort fest.
- **Goethe-Module für Englischsprachige:** Prüfungstexte und Antworten sind
  jetzt deutsch wie in der echten Prüfung. Englisch bleibt nur als Hilfe an
  Frage und Erklärung.
- **Zählwörter (Thai):** Die Erklärung „zwischen Zahl und Nomen“ war falsch.
  Richtig ist Nomen + Zahl + Zählwort. Korrigiert in allen 20 Sprachen,
  dazu der Hinweis und die Lösung („ein Katze“ → „1 × Katze“).
- **ser/estar:** Die Lösung war immer in der 3. Person („Yo está“). Jetzt
  „Yo estoy“ und „Los niños están“.
- **Präsens-Endungen (Spanisch):** Antworten standen doppelt zur Wahl, und
  Verben mit Akzent- oder Schreibwechsel (evaluar, proteger …) bekamen falsche
  Lösungen. Diese Verben sind ausgenommen; 240 von 254 bleiben.
- **Unregelmäßige Verben / Dritte Form:** doppelte Antwortoptionen entfernt.
- **„Sag es“:** Die Musterlösung steht als Text vor der Selbstbewertung; das
  erfundene „✓ Genau richtig“ danach ist weg. Thai-Eingaben ohne Leerzeichen
  gelten als richtig.
- **Heutige Runde:** Die Zusammenfassung zählt übersprungene Bereiche nicht
  mehr als erledigt.
- **Englische Lautschrift** einheitlich mit einem Schrägstrich („/fiːd/“
  statt „//fiːd//“).

### Mehrsprachigkeit – behoben

- **Urdu** läuft wie Arabisch von rechts nach links; die Seite trägt die
  richtige Sprachangabe (`lang`).
- **Fehlende Übersetzung** fällt auf Englisch statt auf Deutsch zurück, außer
  auf der deutschen Oberfläche.

### Entwicklerstudio – behoben

- **Wartungskarte entfernt.** Ihr Knopf „alles Generierte löschen“ hätte den
  gesamten Katalog gelöscht, obwohl der Text das Gegenteil versprach. Die
  zugehörige Helper-Route gibt es nicht mehr.
- **Gelöschtes bleibt gelöscht.** Löschen im Prüfbericht (Katalog und Stage)
  trägt den Eintrag in `catalog.deleted` ein. Vorher kam er beim nächsten
  Export aus dem Browser-Speicher zurück.
- **Vokabeln löschen nimmt ihre Bilder mit.** Vorher blieb das Bild verwaist,
  und jeder folgende Publish scheiterte am Bild-Vertrag.
- **Fehlerprotokoll** legt `pipeline/logs` bei Bedarf selbst an (frischer Klon).

### Release

- **Cloud-Build (EAS) blockiert nur noch bei echten Fehlern.** Fehlende Bilder,
  Hörclips oder Dialoge sind eine Warnung. Integritätsfehler (kaputte oder
  verwaiste Dateien, Budget) blockieren weiterhin.

### Aufgeräumt

- Einmal-Skripte, veraltete Dokumente und 16.700 Laufprotokolle aus dem
  Repository entfernt; AGENTS.md von 110 KB auf einen Kurzstand gekürzt.
- Großen Altbericht (188 MB) aus dem Git-Verlauf getilgt, damit das Repository
  auf GitHub passt.

### Tests

- 1242 Jest-Tests, 57 Skript-Tests. Neu: Regressionstests für alle Punkte oben
  (Kartenreihenfolge, Lesetext-Freischaltung, Synonyme, Englisch ohne Deutsch,
  ser/estar, Präsens-Endungen, Thai-Leerzeichen, Löschen mit Bildern,
  `deleted`-Vermerk, entfernte Route, EAS-Warnung).

### Bekannt, noch offen

- Stammformen (Deutsch): Verben mit beiden Hilfsverben („ist/hat geritten“)
  werten eine richtige Antwort als falsch.
- Arabisch: „مقال“ für die Artikel-Übung, Untertitel in Umgangssprache.
- Fest deutsch: „Plural:“ beim Schreiben, Fehlermeldungen der Datensicherung.
- Keine Pluralregeln („1 Wörter“).
- Studio: Der „schlaue Export“ lädt Clips immer neu hoch; „Neu erzeugen“ im
  Prüfbericht überspringt vorhandene Clips.
