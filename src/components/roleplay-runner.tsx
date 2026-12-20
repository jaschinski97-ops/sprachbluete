import { levelLabelKey } from '@/lib/learning-stages';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { LanguagePalette } from './character-palette';
import { ENTER_PRUEFT } from './sentence-input';
import { ThemedButton } from './themed-button';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  hasPronunciationClip,
  isLanguageAvailable,
  playPronunciationWithStatus,
  stopPronunciation,
} from '@/lib/audio';
import { localizedSituation, type ConversationSituation, type ConversationTurn } from '@/lib/conversation/types';
import { type Rating } from '@/lib/fsrs/types';
import { TranslationKey, useLocale } from '@/lib/i18n';
import { targetLanguageOf, type LanguageCode, type PairDirection } from '@/lib/languages/types';
import { loadSituations } from '@/lib/repository';
import {
  bewertungFuerErgebnis,
  type ProduktionsErgebnis,
} from '@/lib/production/compare';
import { ERKENNUNGS_FEHLER_KEYS, spracherkennung, type ErkennungsFehler, type ErkennungsNaht } from '@/lib/speaking/recognition';
import { compareDialogue } from '@/lib/production/dialogue-compare';
import { erkennungsLocale, learningLanguage, zeigtUmschrift } from '@/lib/languages/definitions';

/**
 * Rollenspiel aus den vorhandenen Situationen (Schritt 3, Lern-Reiter-Ausbau).
 *
 * DIE ROLLENVERTEILUNG: Die App spricht die Partnerrolle (Text + Ton), die
 * lernende Person übernimmt ihre eigenen Zeilen — angezeigt nur die deutsche
 * Bedeutung, produziert wird selbst: getippt (tolerant geprüft, wie in
 * „Sag es auf …"), gesprochen mit Erkennung, wenn das Gerät sie hat, oder
 * nach der Musterlösung selbst bewertet. Die Szenen stammen wörtlich aus
 * dem erzeugten Bestand (`loadSituations`), nichts wird neu geschrieben.
 *
 * KEIN FSRS: Das Rollenspiel ist Szenenübung, keine Kartenarbeit — die
 * Vokabelwiederholung läuft über Karteikarte, Diktat und „Sag es auf …“.
 * Die Zusammenfassung zählt nur die eigenen Zeilen.
 */

// Selbstbewertung nach der Musterlösung (Gut/Schwer/Nochmal; „Leicht“ wird nie angeboten).
// Der Wert fließt nur in die Zählung der „sicheren“ Zeilen, nicht in FSRS.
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
 * Rollenspiel-Übung für eine Richtung: Szene wählen (oder per `situationId` direkt eine feste Szene), dann
 * Zeile für Zeile durch das Skript. Die Szenen kommen aus `loadSituations`, gefiltert auf die Lernsprache und
 * in der App-Sprache beschriftet. `onExit` verlässt die Übung, auch aus der Szenenliste und mitten in einer Szene.
 */
export function RoleplayRunner({
  direction,
  situationId,
  onExit,
  showBack = true,
}: {
  direction: PairDirection;
  situationId?: string;
  onExit: () => void;
  showBack?: boolean;
}) {
  const { t, uiLanguage } = useLocale();
  const colors = useTheme();
  const sprache = targetLanguageOf(direction);
  // Spracherkennung des Geräts (Web oder nativ); `verfuegbar` entscheidet, ob der Sprechknopf erscheint.
  const naht = useMemo(() => spracherkennung(), []);

  // `szenen`: alle passenden Szenen (null = lädt noch); `szene`: gewählte Szene; `stufe`: Index der aktuellen
  // Skriptzeile; `eigene`/`sichere`: beantwortete eigene Zeilen und davon mit Bewertung „Schwer“ oder besser.
  const loadKey = `${sprache}:${uiLanguage}:${situationId ?? ''}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    szenen: ConversationSituation[];
    defaultSzene: ConversationSituation | null;
  } | null>(null);
  const [selected, setSelected] = useState<{ key: string; szene: ConversationSituation | null } | null>(null);
  const [stufe, setStufe] = useState(0);
  const [eigene, setEigene] = useState(0);
  const [sichere, setSichere] = useState(0);
  const advancedStepRef = useRef<string | null>(null);
  const szenen = loaded?.key === loadKey ? loaded.szenen : null;
  const szene = selected?.key === loadKey
    ? selected.szene
    : loaded?.key === loadKey
      ? loaded.defaultSzene
      : null;

  const startSzene = (nextSzene: ConversationSituation) => {
    advancedStepRef.current = null;
    setSelected({ key: loadKey, szene: nextSzene });
    setStufe(0);
    setEigene(0);
    setSichere(0);
  };

  // Szenen der Lernsprache laden (Richtung endet auf `_to_<Lernsprache>`); mit `situationId` startet direkt diese.
  // Beim Verlassen oder Sprachwechsel verstummt die Wiedergabe der Partnerzeile.
  useEffect(() => {
    let cancelled = false;
    advancedStepRef.current = null;
    loadSituations()
      .then((alle) => {
        if (cancelled) return;
        const matching = alle.filter((s) => s.direction.endsWith(`_to_${sprache}`))
          .filter((s) => !situationId || s.id === situationId)
          .map((s) => localizedSituation(s, uiLanguage));
        setLoaded({
          key: loadKey,
          szenen: matching,
          defaultSzene: situationId ? (matching[0] ?? null) : null,
        });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key: loadKey, szenen: [], defaultSzene: null });
      });
    return () => {
      cancelled = true;
      void stopPronunciation();
    };
  }, [sprache, uiLanguage, situationId, loadKey]);

  if (szenen === null) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.assembling')}
      </ThemedText>
    );
  }

  if (szenen.length === 0) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('mode.rollenspiel')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('conversation.noneForDirection')}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    );
  }

  if (!szene) {
    return (
      <>
        <View style={styles.headerRow}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('roleplay.pick')}
          </ThemedText>
          <Pressable
            onPress={() => startSzene(szenen[Math.floor(Math.random() * szenen.length)])}
            accessibilityRole="button"
            accessibilityLabel={t('roleplay.random')}
            style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
            <ThemedText type="small" style={{ color: colors.accent }}>
              {t('roleplay.random')}
            </ThemedText>
          </Pressable>
        </View>
        {/* Verlassen auch hier: Die Szenenliste war der einzige Runner-Zweig
            ohne Rückweg (Nutzerbefund 21.09.2026). */}
        {showBack ? (
          <View style={styles.actions}>
            <ThemedButton label={t('common.back')} onPress={onExit} />
          </View>
        ) : null}
        <View style={styles.szeneListe}>
          {szenen.map((situation) => (
            <Pressable
              key={situation.id}
              onPress={() => startSzene(situation)}
              accessibilityRole="button"
              accessibilityLabel={t('dashboard.cta', { direction: situation.title })}
              style={({ pressed }) => [pressed && styles.pressed]}>
              <ThemedView type="backgroundElement" style={styles.szeneZeile}>
                <ThemedText type="smallBold" style={styles.szeneTitel}>
                  {situation.title}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t(levelLabelKey(situation.level))} · {situation.setting}
                </ThemedText>
              </ThemedView>
            </Pressable>
          ))}
        </View>
      </>
    );
  }

  const zeile = szene.scriptTurns[stufe];

  // Hinter der letzten Zeile: Zusammenfassung. Mit fester `situationId` gibt es keine Szenenliste zum Zurückkehren.
  if (!zeile) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('roleplay.done')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('roleplay.score', { done: eigene, correct: sichere })}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton
            label={t('roleplay.otherScene')}
            onPress={() => {
              advancedStepRef.current = null;
              if (situationId) onExit();
              else setSelected({ key: loadKey, szene: null });
              void stopPronunciation();
            }}
          />
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    );
  }

  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        {szene.title} · {t('roleplay.progress', { index: stufe + 1, total: szene.scriptTurns.length })} ·{' '}
        {t('roleplay.score', { done: eigene, correct: sichere })}
      </ThemedText>
      <SzeneZeile
        key={`${szene.id}:${stufe}`}
        zeile={zeile}
        sprache={sprache}
        erkenne={naht.erkennen}
        hatErkennung={naht.verfuegbar}
        erkennungImBrowser={naht.art === 'browser'}
        onWeiter={(sicher2) => {
          const stepKey = `${szene.id}:${stufe}`;
          if (advancedStepRef.current === stepKey) return;
          advancedStepRef.current = stepKey;
          // Partnerzeilen (Bewertung `null`) zählen nicht; bei eigenen gilt Schwer (2) oder besser als „sicher“.
          if (zeile.speaker === 'learner') {
            setEigene((v) => v + 1);
            if (sicher2 !== null && sicher2 >= 2) setSichere((v) => v + 1);
          }
          setStufe((v) => v + 1);
        }}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {t('roleplay.note')}
      </ThemedText>
      {/* Abbrechen mitten in der Szene — vorher gab es hier keinen Rückweg
          (Nutzerbefund 21.09.2026). */}
      {showBack ? (
        <View style={styles.actions}>
          <ThemedButton label={t('common.back')} onPress={() => { void stopPronunciation(); onExit(); }} />
        </View>
      ) : null}
    </>
  );
}

/**
 * Eine einzelne Skriptzeile. Partnerzeile: wird vorgelesen und angezeigt. Eigene Zeile: nur die Bedeutung ist
 * sichtbar; die Antwort wird getippt, gesprochen (`erkenne`, falls `hatErkennung`) oder nach Blick auf die
 * Musterlösung selbst bewertet. `onWeiter` meldet die Bewertung (`null` bei Partnerzeilen) an die Szene.
 */
function SzeneZeile({
  zeile,
  sprache,
  erkenne,
  hatErkennung,
  erkennungImBrowser,
  onWeiter,
}: {
  zeile: ConversationTurn;
  sprache: LanguageCode;
  erkenne?: ErkennungsNaht['erkennen'];
  hatErkennung: boolean;
  /** Nur im Browser geht die Aufnahme an einen Anbieter (Hinweis neben dem Knopf). */
  erkennungImBrowser: boolean;
  onWeiter: (sicher: Rating | null) => void;
}) {
  const { t, languageName } = useLocale();
  const colors = useTheme();
  const anDerReihe = zeile.speaker === 'learner';
  // Zustand der eigenen Zeile: Eingabe → Ergebnis des tolerant geprüften Vergleichs oder Selbstbewertung
  // (`selbstOffen`).
  const [eingabe, setEingabe] = useState('');
  const [ergebnis, setErgebnis] = useState<ProduktionsErgebnis | null>(null);
  const [selbstOffen, setSelbstOffen] = useState(false);
  const [hoert, setHoert] = useState(false);
  const [erkennungsFehler, setErkennungsFehler] = useState<ErkennungsFehler | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const mountedRef = useRef(true);
  const advancedRef = useRef(false);
  const playSeqRef = useRef(0);
  const listeningRef = useRef(false);
  const recognitionSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      playSeqRef.current += 1;
      recognitionSeqRef.current += 1;
      void stopPronunciation();
    };
  }, []);

  const weiter = (sicher: Rating | null) => {
    if (advancedRef.current) return;
    advancedRef.current = true;
    recognitionSeqRef.current += 1;
    void stopPronunciation();
    onWeiter(sicher);
  };

  // Zeile vorlesen (Clip oder Systemstimme). Fehlt beides, bleibt es still und der Text bleibt sichtbar.
  const spiele = useCallback(() => {
    const reqId = ++playSeqRef.current;
    void (async () => {
      try {
        const request = {
          text: zeile.thai,
          language: sprache,
          purpose: 'sentence' as const,
        };
        const hasClip = await hasPronunciationClip(request);
        if (!mountedRef.current || playSeqRef.current !== reqId) return;
        if (!hasClip) {
          const available = await isLanguageAvailable(sprache);
          if (!mountedRef.current || playSeqRef.current !== reqId) return;
          if (available === false) return;
        }
        await playPronunciationWithStatus(request);
      } catch {
        // Ohne Ton bleibt der Text sichtbar — die Szene läuft weiter.
      }
    })();
  }, [zeile.thai, sprache]);

  // Partnerzeilen spielen automatisch beim Einblenden; die eigene Zeile wartet auf die lernende Person.
  useEffect(() => {
    if (!anDerReihe) spiele();
  }, [anDerReihe, spiele]);

  // Gesprochene Antwort: Das erkannte Ergebnis wird wie getippter Text geprüft; `hoert` zeigt die laufende Aufnahme.
  const sprechenStarten = () => {
    if (!erkenne || listeningRef.current || hoert) return;
    playSeqRef.current += 1;
    listeningRef.current = true;
    const reqId = ++recognitionSeqRef.current;
    setErkennungsFehler(null);
    setHoert(true);
    void (async () => {
      try {
        await stopPronunciation();
        if (!mountedRef.current || recognitionSeqRef.current !== reqId) return;
        const text = await erkenne({
          language: erkennungsLocale(sprache),
          onHoeren: (aktiv) => {
            if (mountedRef.current && recognitionSeqRef.current === reqId) setHoert(aktiv);
          },
          onFehler: (fehler) => {
            if (mountedRef.current && recognitionSeqRef.current === reqId) setErkennungsFehler(fehler);
          },
          hinweise: [zeile.thai],
        });
        if (!mountedRef.current || recognitionSeqRef.current !== reqId) return;
        if (text) {
          setEingabe(text);
          setErgebnis(compareDialogue(text, zeile.thai, sprache));
        }
      } finally {
        if (recognitionSeqRef.current === reqId) {
          listeningRef.current = false;
          if (mountedRef.current) setHoert(false);
        }
      }
    })();
  };

  // Eigene Zeile in drei Zuständen: Eingabe offen → Prüfergebnis (Bewertung via `bewertungFuerErgebnis`: genau = Gut,
  // Akzent/Tonzeichen fehlen = Schwer) → bei „falsch“ oder auf Wunsch die Selbstbewertung nach der Musterlösung.
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="small" themeColor="textSecondary">
        {anDerReihe ? t('roleplay.yourTurn') : t('conversation.partner')}
      </ThemedText>
      {!anDerReihe ? (
        <>
          <ThemedText type="subtitle">{zeile.thai}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {zeigtUmschrift(sprache) ? `${zeile.roman} · ` : ''}{zeile.german}
          </ThemedText>
          <View style={styles.actions}>
            <Pressable
              onPress={spiele}
              accessibilityRole="button"
              accessibilityLabel={t('conversation.listenA11y', { text: zeile.thai })}
              style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
              <ThemedText type="small" style={{ color: colors.accent }}>
                {t('drill.playAgain')}
              </ThemedText>
            </Pressable>
            <ThemedButton label={t('common.next')} onPress={() => weiter(null)} />
          </View>
        </>
      ) : (
        <>
          <ThemedText type="subtitle" maxFontSizeMultiplier={2}>
            {zeile.german}
          </ThemedText>
          {ergebnis === null && !selbstOffen ? (
            <>
              <TextInput
                value={eingabe}
                onChangeText={setEingabe}
                onSubmitEditing={() => {
                  if (!eingabe.trim()) return;
                  recognitionSeqRef.current += 1;
                  listeningRef.current = false;
                  setHoert(false);
                  setErgebnis(compareDialogue(eingabe, zeile.thai, sprache));
                }}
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
                <ThemedButton
                  label={t('dictation.check')}
                  // Leer ergab „Andere Formulierung“ — irreführend (Testlauf 08.10.2026).
                  disabled={!eingabe.trim()}
                  onPress={() => {
                    recognitionSeqRef.current += 1;
                    listeningRef.current = false;
                    setHoert(false);
                    setErgebnis(compareDialogue(eingabe, zeile.thai, sprache));
                  }}
                />
                {hatErkennung ? (
                  <ThemedButton
                    label={hoert ? t('production.listening') : t('production.speakA11y')}
                    disabled={hoert}
                    onPress={sprechenStarten}
                  />
                ) : null}
                <Pressable
                  onPress={() => {
                    recognitionSeqRef.current += 1;
                    listeningRef.current = false;
                    setHoert(false);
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
              {hatErkennung && erkennungImBrowser ? (
                <ThemedText type="small" themeColor="textSecondary">{t('production.recognitionPrivacy')}</ThemedText>
              ) : null}
            </>
          ) : null}
          {ergebnis !== null ? (
            <>
              <ThemedText type="smallBold">
                {ergebnis.bewertung === 'wrong'
                  ? t('learning.compareUnknown')
                  : ergebnis.bewertung === 'accent'
                    ? t('production.accentHint', { target: ergebnis.ziel })
                    : t('sentence.correct')}
              </ThemedText>
              {eingabe.trim() ? <>
                <ThemedText type="smallBold">{t('roleplay.answer')}</ThemedText>
                <ThemedText>{eingabe}</ThemedText>
              </> : null}
              <ThemedText type="smallBold">{t('answer.modelTitle')}</ThemedText>
              <ThemedText type="subtitle">{zeile.thai}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {zeigtUmschrift(sprache) ? zeile.roman : ''}
              </ThemedText>
              <ThemedButton
                label={t('common.next')}
                onPress={() => weiter(bewertungFuerErgebnis(ergebnis.bewertung))}
              />
              {ergebnis.bewertung === 'wrong' ? <ThemedButton label={t('production.selfRate')}
                onPress={() => { setErgebnis(null); setSelbstOffen(true); }} /> : null}
            </>
          ) : null}
          {selbstOffen && ergebnis === null ? (
            <>
              {eingabe.trim() ? <>
                <ThemedText type="smallBold">{t('roleplay.answer')}</ThemedText>
                <ThemedText>{eingabe}</ThemedText>
              </> : null}
              <ThemedText type="smallBold">{t('answer.modelTitle')}</ThemedText>
              <ThemedText type="subtitle">{zeile.thai}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {zeigtUmschrift(sprache) ? zeile.roman : ''}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t('production.selfRatingTitle')}
              </ThemedText>
              <View style={styles.actions}>
                {SELBST_RATINGS.map(({ rating, key }) => (
                  <Pressable
                    key={rating}
                    onPress={() => weiter(rating)}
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
        </>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  tapTarget: {
    minHeight: 44,
    justifyContent: 'center',
  },
  ratingPill: {
    minHeight: 44,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
    justifyContent: 'center',
    alignItems: 'center',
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
  szeneListe: {
    gap: Spacing.two,
  },
  szeneZeile: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
    minHeight: 44,
    justifyContent: 'center',
  },
  szeneTitel: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
