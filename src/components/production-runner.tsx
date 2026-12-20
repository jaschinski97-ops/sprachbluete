import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { LanguagePalette } from './character-palette';
import { ENTER_PRUEFT } from './sentence-input';
import { ThemedButton } from './themed-button';
import { ThemedText, displayLineHeight } from './themed-text';
import { ThemedView } from './themed-view';
import { Spacing, type ThemeColor } from '@/constants/theme';
import { dictationConfigFor } from '@/data/dictation-config';
import { useTheme } from '@/hooks/use-theme';
import {
  hasPronunciationClip,
  isLanguageAvailable,
  playPronunciationWithStatus,
  stopPronunciation,
} from '@/lib/audio';
import { scoreDictation, type DictationDiffToken } from '@/lib/dictation/scoring';
import { type Rating } from '@/lib/fsrs/types';
import { TranslationKey, useLocale } from '@/lib/i18n';
import { targetLanguageOf, type PairDirection } from '@/lib/languages/types';
import { erkennungsLocale, learningLanguage } from '@/lib/languages/definitions';
import { loadOrCreateCardState, rateCard } from '@/lib/repository';
import type { LearningStage } from '@/lib/learning-stages';
import { recordDrill } from '@/lib/review-log';
import {
  bewertungFuerErgebnis,
  vergleicheProduktion,
  type ProduktionsErgebnis,
} from '@/lib/production/compare';
import {
  produktionsAufgaben,
  type ProduktionsAufgabe,
} from '@/lib/production/tasks';
import { ERKENNUNGS_FEHLER_KEYS, spracherkennung, type ErkennungsFehler } from '@/lib/speaking/recognition';

/**
 * „Sag es auf …“ (Schritt 3, Lern-Reiter-Ausbau): Die App zeigt die
 * Bedeutung, die lernende Person bildet die Form selbst — gesprochen oder
 * getippt.
 *
 * DREI WEGE ZUR ANTWORT:
 *   1. Sprechen mit Spracherkennung, WENN das Gerät sie hat (Web-Browser).
 *      Der erkannte Text läuft durch denselben toleranten Vergleich wie das
 *      Getippte.
 *   2. Tippen — tolerant geprüft: Groß-/Kleinschreibung und Satzzeichen
 *      zählen nicht, Akzente/Tonzeichen als Hinweis statt Fehler.
 *   3. Selbst bewerten nach der Musterlösung — wenn keine Erkennung zur
 *      Verfügung steht oder der eigene Weg der ehrlichere ist.
 *
 * DAS ERGEBNIS FLIESST IN DIE WIEDERHOLUNG EIN: dieselbe FSRS-Karte wie
 * Karteikarte und Diktat. Genau richtig → „Gut"; richtig mit Hinweis
 * (Akzent/Tonzeichen) → „Schwer"; falsch bewertet die lernende Person
 * selbst — „Nochmal" oder ohne Bewertung weiter.
 */

// Selbstbewertung (Gut/Schwer/Nochmal) nach der Musterlösung; „Leicht“ wird hier bewusst nicht angeboten.
const SELBST_RATINGS: { rating: 1 | 2 | 3; key: TranslationKey }[] = [
  { rating: 3, key: 'rating.good' },
  { rating: 2, key: 'rating.hard' },
  { rating: 1, key: 'rating.again' },
];

const SELF_RATING_COLORS: Record<1 | 2 | 3, { bg: ThemeColor; text: ThemeColor }> = {
  3: { bg: 'rateGoodBg', text: 'rateGoodText' },
  2: { bg: 'rateHardBg', text: 'rateHardText' },
  1: { bg: 'rateAgainBg', text: 'rateAgainText' },
};

/**
 * Übung „Sag es auf …“ für eine Richtung: zeigt die Bedeutung, die lernende Person liefert das Lernwort bzw. den
 * Satz (getippt, gesprochen oder selbst bewertet). Aufgaben kommen aus `produktionsAufgaben` (nur aus `stage`),
 * jede Bewertung schreibt dieselbe FSRS-Karte fort wie Karteikarte und Diktat. `onExit` verlässt die Übung.
 */
export function ProductionRunner({
  direction,
  stage,
  onExit,
}: {
  direction: PairDirection;
  /** Wörter und Sätze nur aus dieser Stufe. */
  stage?: LearningStage;
  onExit: () => void;
}) {
  const [round, setRound] = useState(0);
  const newRound = useCallback(() => setRound((value) => value + 1), []);
  return (
    <ProductionRound
      key={`${direction}:${stage ?? ''}:${round}`}
      direction={direction}
      stage={stage}
      onNewRound={newRound}
      onExit={onExit}
    />
  );
}

function ProductionRound({
  direction,
  stage,
  onNewRound,
  onExit,
}: {
  direction: PairDirection;
  stage?: LearningStage;
  onNewRound: () => void;
  onExit: () => void;
}) {
  const { t, languageName } = useLocale();
  const colors = useTheme();
  const sprache = targetLanguageOf(direction);
  // Spracherkennung des Geräts; ohne sie (`verfuegbar` false) gibt es nur Tippen und Selbstbewertung.
  const naht = useMemo(() => spracherkennung(), []);

  // `ergebnis`: tolerant geprüfte Antwort (null = noch offen); `selbstOffen`: Musterlösung zeigen und selbst bewerten;
  // `falschBewertung`: Selbstbewertung nach einem falschen Ergebnis (die Karte wird nur fortgeschrieben,
  // wenn eine Stufe gewählt wird).
  const [aufgaben, setAufgaben] = useState<ProduktionsAufgabe[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [eingabe, setEingabe] = useState('');
  const [ergebnis, setErgebnis] = useState<ProduktionsErgebnis | null>(null);
  const [selbstOffen, setSelbstOffen] = useState(false);
  const [hoert, setHoert] = useState(false);
  const [erkennungsFehler, setErkennungsFehler] = useState<ErkennungsFehler | null>(null);
  const [falschBewertung, setFalschBewertung] = useState<Rating | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const loadGen = useRef(0);
  const recGen = useRef(0);
  const hoertRef = useRef(false);
  const closedTaskKeyRef = useRef<string | null>(null);
  const selbstOffenTaskKeyRef = useRef<string | null>(null);
  const ratedTaskKeyRef = useRef<string | null>(null);
  const advancedFromRef = useRef<number | null>(null);

  // Runde laden; bei Richtungs-/Stufenwechsel oder Unmount veraltete Antworten und laufende Erkennung verwerfen.
  useEffect(() => {
    const loadRef = loadGen;
    const recRef = recGen;
    const listeningRef = hoertRef;
    const gen = ++loadRef.current;
    produktionsAufgaben({ direction, stage })
      .then((items) => {
        if (gen !== loadRef.current) return;
        setAufgaben(items.length > 0 ? items : []);
      })
      .catch((e) => {
        if (gen !== loadRef.current) return;
        setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      loadRef.current += 1;
      recRef.current += 1;
      listeningRef.current = false;
      void stopPronunciation();
    };
  }, [direction, stage]);

  const aufgabe = aufgaben && aufgaben.length > 0 ? aufgaben[index] : null;
  const taskKey = aufgabe ? `${index}:${aufgabe.id}` : null;

  /** Schreibt die Karte mit der Bewertung fort — der Kern von „fließt ein“. */
  const schreiben = useCallback(
    async (rating: Rating) => {
      if (!aufgabe) return;
      try {
        const card = await loadOrCreateCardState(aufgabe.vocabId, direction);
        await rateCard(card, rating);
      } catch {
        // Ein fehlgeschlagenes Kartenschreiben darf die Runde nicht stoppen.
      }
      // Für die Tagesstatistik gilt alles außer „Nochmal“ als richtig.
      await recordDrill(rating !== 1, Date.now(), undefined, 'produktion', direction).catch(() => {});
    },
    [aufgabe, direction]
  );

  // Antwort (getippt oder erkannt) prüfen: genau → „Gut“, nur Akzent/Tonzeichen abweichend → „Schwer“; beides wird
  // sofort in die Karte geschrieben. Bei „falsch“ entscheidet die lernende Person selbst (Knöpfe unter dem Ergebnis).
  const pruefen = useCallback(
    (text: string) => {
      if (
        !aufgabe ||
        !taskKey ||
        text.trim().length === 0 ||
        ergebnis !== null ||
        selbstOffen ||
        closedTaskKeyRef.current === taskKey ||
        selbstOffenTaskKeyRef.current === taskKey ||
        ratedTaskKeyRef.current === taskKey
      ) {
        return;
      }
      recGen.current += 1;
      hoertRef.current = false;
      setHoert(false);
      closedTaskKeyRef.current = taskKey;
      setEingabe(text);
      const nextErgebnis = vergleicheProduktion(text, aufgabe.ziel, sprache);
      setErgebnis(nextErgebnis);
      const rating = bewertungFuerErgebnis(nextErgebnis.bewertung);
      if (rating) {
        ratedTaskKeyRef.current = taskKey;
        void schreiben(rating);
      } else {
        setFalschBewertung(null);
      }
    },
    [aufgabe, taskKey, ergebnis, selbstOffen, sprache, schreiben]
  );

  // Sprechen: Der erkannte Text läuft durch denselben Vergleich wie getippter; `hoert` zeigt die laufende Aufnahme.
  const sprechenStarten = useCallback(() => {
    if (
      !naht.erkennen ||
      !taskKey ||
      hoertRef.current ||
      ergebnis !== null ||
      selbstOffen ||
      closedTaskKeyRef.current === taskKey ||
      selbstOffenTaskKeyRef.current === taskKey ||
      ratedTaskKeyRef.current === taskKey
    ) {
      return;
    }
    hoertRef.current = true;
    setHoert(true);
    setErkennungsFehler(null);
    const gen = ++recGen.current;
    void (async () => {
      try {
        const text = await naht.erkennen!({
          language: erkennungsLocale(sprache),
          onHoeren: (listening) => {
            if (gen !== recGen.current) return;
            hoertRef.current = listening;
            setHoert(listening);
          },
          onFehler: (grund) => {
            if (gen !== recGen.current) return;
            setErkennungsFehler(grund);
          },
          ...(aufgabe ? { hinweise: [aufgabe.ziel] } : {}),
        });
        if (gen !== recGen.current) return;
        hoertRef.current = false;
        setHoert(false);
        if (text) pruefen(text);
      } catch {
        if (gen !== recGen.current) return;
        hoertRef.current = false;
        setHoert(false);
        setErkennungsFehler('nichts');
      }
    })();
  }, [naht, taskKey, ergebnis, selbstOffen, sprache, pruefen, aufgabe]);

  /** Musterlösung abspielen — nach der Antwort oder für die Selbstbewertung. */
  const musterAbspielen = useCallback(() => {
    if (!aufgabe) return;
    const gen = loadGen.current;
    void (async () => {
      try {
        const request = {
          text: aufgabe.ziel,
          language: sprache,
          purpose: 'vocabulary' as const,
        };
        if (!await hasPronunciationClip(request) && await isLanguageAvailable(sprache) === false) return;
        if (gen !== loadGen.current) return;
        await playPronunciationWithStatus(request);
      } catch {
        // Ohne Ton bleibt die Lösung sichtbar.
      }
    })();
  }, [aufgabe, sprache]);

  // Zur nächsten Aufgabe; Eingabe, Ergebnis und laufende Erkennung synchron zurücksetzen.
  const weiter = useCallback(() => {
    if (advancedFromRef.current === index) return;
    advancedFromRef.current = index;
    recGen.current += 1;
    hoertRef.current = false;
    setHoert(false);
    setErkennungsFehler(null);
    setEingabe('');
    setErgebnis(null);
    setSelbstOffen(false);
    setFalschBewertung(null);
    setPaletteOpen(false);
    setIndex((value) => value + 1);
  }, [index]);

  if (loadError) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('production.loadFailedTitle')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('cards.assembleFailed', { message: loadError })}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    );
  }

  // Keine aktuelle Aufgabe: entweder Rundenende, keine Wörter für diese Stufe oder noch am Laden.
  if (!aufgabe) {
    if (aufgaben && aufgaben.length > 0 && index >= aufgaben.length) {
      return <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('production.done')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{t('production.doneNote')}</ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('drill.newRound')} onPress={onNewRound} />
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>;
    }
    const leer = aufgaben !== null;
    return leer ? (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">
          {t('production.title', { language: languageName(sprache) })}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('wordSpeaking.noneFor', { language: languageName(sprache) })}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    ) : (
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.assembling')}
      </ThemedText>
    );
  }

  // Kopfzeile mit Fortschritt und Abbrechen (stoppt eine laufende Wiedergabe).
  const kopf = (
    <View style={styles.headerRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {t('drill.questionProgress', { index: index + 1, total: Math.max(aufgaben?.length ?? 0, 1) })}
      </ThemedText>
      <Pressable
        onPress={() => {
          void stopPronunciation();
          onExit();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('drill.exit')}
        style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('drill.exit')}
        </ThemedText>
      </Pressable>
    </View>
  );

  return (
    <>
      {kopf}
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('production.prompt', { language: languageName(sprache) })}
        </ThemedText>
        {/* Die Bedeutung — groß, wie die Karten-Vorderseite. */}
        <ThemedText type="subtitle" maxFontSizeMultiplier={2}>
          {aufgabe.bedeutung}
        </ThemedText>

        {ergebnis === null && !selbstOffen ? (
          <>
            <TextInput
              value={eingabe}
              onChangeText={setEingabe}
              onSubmitEditing={() => { if (eingabe.trim() && ergebnis === null && !selbstOffen) pruefen(eingabe); }}
              {...ENTER_PRUEFT}
              multiline
              accessibilityLabel={t('production.inputA11y')}
              style={[styles.input, { color: colors.text, borderColor: colors.borderSubtle }]}
            />
            {learningLanguage(sprache).palette !== null ? (
              <>
                <ThemedButton
                  label={`${t('writing.paletteToggle')} · ${paletteOpen ? '−' : '+'}`}
                  accessibilityState={{ expanded: paletteOpen }}
                  onPress={() => setPaletteOpen((value) => !value)}
                />
                {paletteOpen ? (
                  <LanguagePalette
                    language={sprache}
                    onInsert={(character) => setEingabe((current) => current + character)}
                  />
                ) : null}
              </>
            ) : null}
            <View style={styles.actions}>
              {/* Leer prüfen tat nichts — der Knopf ist erst mit Eingabe aktiv (Testlauf 08.10.2026). */}
              <ThemedButton label={t('dictation.check')} disabled={!eingabe.trim()} onPress={() => pruefen(eingabe)} />
              {naht.verfuegbar ? (
                <ThemedButton
                  label={hoert ? t('production.listening') : t('production.speakA11y')}
                  disabled={hoert}
                  onPress={sprechenStarten}
                />
              ) : null}
              <Pressable
                onPress={() => {
                  if (
                    !taskKey ||
                    ergebnis !== null ||
                    selbstOffen ||
                    closedTaskKeyRef.current === taskKey ||
                    selbstOffenTaskKeyRef.current === taskKey ||
                    ratedTaskKeyRef.current === taskKey
                  ) {
                    return;
                  }
                  recGen.current += 1;
                  hoertRef.current = false;
                  setHoert(false);
                  selbstOffenTaskKeyRef.current = taskKey;
                  setSelbstOffen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('production.selfRate')}
                style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('production.selfRate')}
                </ThemedText>
              </Pressable>
            </View>
            {erkennungsFehler ? (
              <ThemedText type="small" themeColor="error" accessibilityLiveRegion="polite">
                {Platform.OS === 'ios' && erkennungsFehler === 'sprache-fehlt'
                  ? t('recognition.iosOfflineExplain', { language: languageName(sprache) })
                  : t(ERKENNUNGS_FEHLER_KEYS[erkennungsFehler])}
              </ThemedText>
            ) : null}
            {/* Nur im Browser geht die Aufnahme an einen Anbieter; auf dem Gerät bleibt sie lokal. */}
            {naht.verfuegbar && naht.art === 'browser' ? (
              <ThemedText type="small" themeColor="textSecondary">{t('production.recognitionPrivacy')}</ThemedText>
            ) : null}
          </>
        ) : null}

        {ergebnis !== null ? (
          <>
            <ThemedText type="smallBold">
              {ergebnis.bewertung === 'wrong'
                ? t('drill.wrong')
                : ergebnis.bewertung === 'accent'
                  ? t('production.accentHint', { target: ergebnis.ziel })
                  : t('drill.exact')}
            </ThemedText>
            {ergebnis.bewertung !== 'exact' && eingabe.trim() ? (
              <ProductionDiff
                given={eingabe}
                target={ergebnis.ziel}
                showModel={ergebnis.bewertung === 'wrong'}
                diff={scoreDictation(eingabe, ergebnis.ziel, dictationConfigFor(sprache)).diff}
                successColor={colors.success}
                errorColor={colors.error}
                themeText={colors.text}
              />
            ) : (
              <ThemedText type="subtitle">{ergebnis.ziel}</ThemedText>
            )}
            {aufgabe.roman && aufgabe.roman !== ergebnis.ziel ? (
              <ThemedText type="small" themeColor="textSecondary">
                {aufgabe.roman}
              </ThemedText>
            ) : null}
            <View style={styles.actions}>
              <Pressable
                onPress={musterAbspielen}
                accessibilityRole="button"
                accessibilityLabel={t('answer.listenModel')}
                style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
                <ThemedText type="small" style={{ color: colors.accent }}>
                  {t('answer.listenModel')}
                </ThemedText>
              </Pressable>
              {ergebnis.bewertung === 'wrong' && falschBewertung === null ? (
                SELBST_RATINGS.map(({ rating, key }) => (
                  <Pressable
                    key={rating}
                    onPress={() => {
                      if (!taskKey || ratedTaskKeyRef.current === taskKey) return;
                      ratedTaskKeyRef.current = taskKey;
                      setFalschBewertung(rating);
                      void schreiben(rating);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t('rating.a11y', { label: t(key) })}
                    style={({ pressed }) => [pressed && styles.pressed]}>
                    <View style={[styles.ratingPill, { backgroundColor: colors[SELF_RATING_COLORS[rating].bg] }]}>
                      <ThemedText type="smallBold" style={{ color: colors[SELF_RATING_COLORS[rating].text] }}>
                        {t(key)}
                      </ThemedText>
                    </View>
                  </Pressable>
                ))
              ) : null}
            </View>
            <ThemedButton label={t('common.next')} onPress={weiter} />
          </>
        ) : null}

        {selbstOffen && ergebnis === null ? (
          <>
            {/* Die Musterlösung steht VOR der Bewertung da — sonst bewertet
                man sich gegen etwas, das man nur gehört hat. */}
            <ThemedText type="subtitle">{aufgabe.ziel}</ThemedText>
            {aufgabe.roman && aufgabe.roman !== aufgabe.ziel ? (
              <ThemedText type="small" themeColor="textSecondary">
                {aufgabe.roman}
              </ThemedText>
            ) : null}
            <View style={styles.actions}>
              <Pressable
                onPress={musterAbspielen}
                accessibilityRole="button"
                accessibilityLabel={t('answer.listenModel')}
                style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
                <ThemedText type="small" style={{ color: colors.accent }}>
                  {t('answer.listenModel')}
                </ThemedText>
              </Pressable>
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {t('production.selfRatingTitle')}
            </ThemedText>
            <View style={styles.actions}>
              {SELBST_RATINGS.map(({ rating, key }) => (
                <Pressable
                  key={rating}
                  onPress={() => {
                    if (!taskKey || ratedTaskKeyRef.current === taskKey) return;
                    ratedTaskKeyRef.current = taskKey;
                    // Die Lösung stand schon da; ein „✓ Genau richtig“ wäre
                    // hier erfunden — die Bewertung ist die eigene.
                    void schreiben(rating);
                    weiter();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('rating.a11y', { label: t(key) })}
                  style={({ pressed }) => [pressed && styles.pressed]}>
                  <View style={[styles.ratingPill, { backgroundColor: colors[SELF_RATING_COLORS[rating].bg] }]}>
                    <ThemedText type="smallBold" style={{ color: colors[SELF_RATING_COLORS[rating].text] }}>
                      {t(key)}
                    </ThemedText>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ThemedView>
      <ThemedText type="small" themeColor="textSecondary">
        {t('production.note')}
      </ThemedText>
    </>
  );
}

/** Zeigt die eigene Antwort plus Wort-/Zeichen-Diff (analog Diktat). */
function ProductionDiff({
  given,
  target,
  showModel,
  diff,
  successColor,
  errorColor,
  themeText,
}: {
  given: string;
  target: string;
  showModel: boolean;
  diff: DictationDiffToken[];
  successColor: string;
  errorColor: string;
  themeText: string;
}) {
  const { t } = useLocale();
  const farbige = diff.filter((token) => token.status !== 'extra');
  const zuviel = diff.filter((token) => token.status === 'extra').map((token) => token.text.trim()).filter(Boolean);
  const diffText = farbige.map((token) => token.text).join('').trim();
  return (
    <View style={styles.diffBlock}>
      <ThemedText type="small" themeColor="textSecondary">
        {t('roleplay.answer')}: {given}
      </ThemedText>
      <Text maxFontSizeMultiplier={2} style={{ color: themeText, fontSize: 24, lineHeight: displayLineHeight(24, 2) }}>
        {farbige.map((token, position) => (
          <Text key={position} style={{ color: token.status === 'match' ? successColor : errorColor }}>
            {token.text}
          </Text>
        ))}
      </Text>
      {zuviel.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('dictation.tooMuch', { tokens: zuviel.join(' ') })}
        </ThemedText>
      ) : null}
      {showModel && target.trim() && target.trim() !== diffText ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('answer.modelTitle')}: {target}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  diffBlock: {
    gap: Spacing.one,
  },
  ratingPill: {
    minHeight: 44,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tapTarget: {
    minHeight: 44,
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two,
    minHeight: 48,
  },
  pressed: {
    opacity: 0.7,
  },
});
