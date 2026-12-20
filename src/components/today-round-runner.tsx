import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AufnahmeVergleich } from './aufnahme-vergleich';
import { LanguagePalette } from './character-palette';
import { Flashcard } from './flashcard';
import { ENTER_PRUEFT } from './sentence-input';
import { ThemedButton } from './themed-button';
import { ThemedText, displayLineHeight } from './themed-text';
import { ThemedView } from './themed-view';
import { Spacing, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  hasPronunciationClip,
  isLanguageAvailable,
  playPronunciationWithStatus,
  stopPronunciation,
} from '@/lib/audio';
import { dictationConfigFor } from '@/data/dictation-config';
import { dictationTasksFor } from '@/lib/dictation/tasks';
import { activeVocabularyFor } from '@/data/active-vocabulary';
import { satzaufgabenFuer, type SatzSprache, type SentenceTask } from '@/data/sentence-tasks';
import { buildDrillSession } from '@/lib/drills/session';
import { seededRandom, shuffled } from '@/lib/drills/random';
import { drillPracticesWords, type DrillQuestion } from '@/lib/drills/types';
import { type Rating } from '@/lib/fsrs/types';
import { TranslationKey, useLocale, type UiLanguage } from '@/lib/i18n';
import { anchorOf, targetLanguageOf, type PairDirection } from '@/lib/languages/types';
import { dictationPromptKey, hoerDrillFuer, learningLanguage, zeigtUmschrift } from '@/lib/languages/definitions';
import { DRILL_PROMPT_KEYS } from '@/lib/exercise-catalog';
import { inStage, type LearningStage } from '@/lib/learning-stages';
import { useReadingAid } from '@/lib/reading-aid';
import { loadOrCreateCardState, rateCard } from '@/lib/repository';
import { recordDrill } from '@/lib/review-log';
import { recordWordPractice } from '@/lib/word-practice';
import {
  buildTodayRound,
  type RoundKind,
  type TodayRound,
} from '@/lib/today-round';
import { ratingForScore, scoreDictation, type DictationDiffToken, type DictationScore } from '@/lib/dictation/scoring';
import { useMicrophoneCapture } from '@/hooks/use-microphone-capture';
import type { CapturedPcm } from '@/lib/speaking';
import { MIC_ERROR_KEYS } from '@/lib/speaking/mic-error-keys';

/**
 * Der Läufer der Heutigen Runde (`lib/today-round` entscheidet, hier wird
 * ausgeführt). Je Segment eine schlanke Übung mit demselben Unterbau wie die
 * Einzelübungen: Karteikarte mit den vier FSRS-Bewertungen, Hör-Quiz über
 * die Drill-Aufgaben, Satz bilden als Zuordnung (Bedeutung → geprüfter
 * Satz), Diktat über Diktat-Aufgaben und -Toleranzen, Shadowing als
 * Mitsprechen ohne Messung.
 *
 * positionierT wird über einen FLACHEN Zeiger (`erledigt`) gerechnet —
 * Segmente sind Abschnitte eines Strangs, und „nächste Aufgabe“ ist immer
 * derselbe Schritt. Segmente ohne Stoff auf dem Gerät (etwa Thai-Hörclips,
 * wenn weder Clip noch Stimme greift) werden ehrlich übersprungen und in
 * der Zusammenfassung genannt. Bewertet wird NUR, wo es immer schon
 * bewertet wurde: Karteikarten und bestandene Diktate.
 */

// FSRS-Bewertung (1–4) → Beschriftung der Bewertungsknöpfe unter der aufgedeckten Karte; darunter ihre Farbpaare.
const RATING_KEYS: Record<Rating, TranslationKey> = {
  1: 'rating.again',
  2: 'rating.hard',
  3: 'rating.good',
  4: 'rating.easy',
};

const RATING_COLORS: Record<Rating, { bg: ThemeColor; text: ThemeColor }> = {
  1: { bg: 'rateAgainBg', text: 'rateAgainText' },
  2: { bg: 'rateHardBg', text: 'rateHardText' },
  3: { bg: 'rateGoodBg', text: 'rateGoodText' },
  4: { bg: 'rateEasyBg', text: 'rateEasyText' },
};

const RATINGS: Rating[] = [1, 2, 3, 4];

// Anzeigenamen der Segmentarten für die Fortschrittszeile und den „übersprungen“-Hinweis.
const SEGMENT_NAMEN: Record<RoundKind, TranslationKey> = {
  cards: 'mode.cards',
  hoeren: 'skill.hoeren',
  satz: 'round.satz',
  diktat: 'mode.dictation',
  shadowing: 'mode.shadowing',
};

// Eine Aufgabe für „Satz bilden“ und Shadowing: der Satz (`text`/`roman`) und seine Bedeutung in der App-Sprache.
type SatzAufgabe = { id: string; vocabId: string; german: string; meaning?: string; text: string; roman: string };

// Mischt die Sätze mit festem Seed (gleiche Runde = gleiche Reihenfolge bei jedem Neuzeichnen) und nimmt `anzahl`.
function satzAufgaben(tasks: SentenceTask[], anzahl: number, seed: number): SatzAufgabe[] {
  return shuffled(tasks, seededRandom(seed))
    .slice(0, anzahl)
    .map((task) => ({ id: task.id, vocabId: task.vocabId, german: task.german, meaning: task.meaning, text: task.text, roman: task.roman }));
}

/**
 * Führt die Heutige Runde aus: `buildTodayRound` liefert den Plan (Segmente mit je `items` Aufgaben), der Runner
 * geht ihn Schritt für Schritt ab. `stage` begrenzt neue Karten und Mischstoff auf die gewählte Stufe;
 * `onExit` verlässt die Runde, „Bereich überspringen“ lässt das aktuelle Segment aus.
 */
export function TodayRoundRunner({
  direction,
  stage,
  onExit,
  onContinue,
  onContinueBacklog,
}: {
  direction: PairDirection;
  /** Stufe aus dem Lern-Reiter: neue Karten und Mischstoff nur aus ihr. */
  stage?: LearningStage;
  onExit: () => void;
  /** Weiter im Lernpfad (08.11.2026): Beschriftung und Sprung zum nächsten Kapitelschritt. */
  onContinue?: { label: string; onPress: () => void };
  /** Optionaler Einstieg in die reine Kartenwiederholung bei offenem Backlog. */
  onContinueBacklog?: () => void;
}) {
  const { t } = useLocale();
  const router = useRouter();
  // Die produzierte Sprache des Paars — im Deutsch-Ziel (th_to_de) werden
  // deutsche Sätze gebildet, diktiert und mitgesprochen, nicht thailändische.
  const sprache = targetLanguageOf(direction);

  // `erledigt`: flacher Zeiger über alle Aufgaben aller Segmente (siehe Kopfkommentar); `uebersprungen`: Segmentarten,
  // die per „Bereich überspringen“ ausgelassen wurden und in der Zusammenfassung genannt werden.
  const [roundGen, setRoundGen] = useState(0);
  const roundKey = `${direction}:${stage ?? ''}:${roundGen}`;
  const [loaded, setLoaded] = useState<{ key: string; runde: TodayRound | null; error: string | null } | null>(null);
  const runde = loaded?.key === roundKey ? loaded.runde : null;
  const loadError = loaded?.key === roundKey ? loaded.error : null;
  const [erledigt, setErledigt] = useState(0);
  const [uebersprungen, setUebersprungen] = useState<RoundKind[]>([]);
  const [requeued, setRequeued] = useState<{ key: string; items: TodayRound['due'] }>({ key: roundKey, items: [] });
  const requeuedCards = useMemo(() => (requeued.key === roundKey ? requeued.items : []), [requeued, roundKey]);
  const [resultState, setResultState] = useState<{ key: string; correct: number; total: number }>({
    key: roundKey,
    correct: 0,
    total: 0,
  });
  const results = resultState.key === roundKey ? resultState : { key: roundKey, correct: 0, total: 0 };
  const loadGen = useRef(0);

  const recordResult = useCallback(
    (correct: boolean) => {
      setResultState((prev) => {
        const base = prev.key === roundKey ? prev : { key: roundKey, correct: 0, total: 0 };
        return { key: roundKey, correct: base.correct + (correct ? 1 : 0), total: base.total + 1 };
      });
    },
    [roundKey]
  );

  // Runde einmal pro Richtung/Stufe/Rundennummer zusammenstellen; beim Verlassen läuft keine Wiedergabe weiter.
  useEffect(() => {
    const genRef = loadGen;
    const gen = ++genRef.current;
    buildTodayRound(direction, undefined, undefined, stage)
      .then((neu) => {
        if (gen === genRef.current) setLoaded({ key: roundKey, runde: neu, error: null });
      })
      .catch((e) => {
        if (gen === genRef.current) {
          setLoaded({ key: roundKey, runde: null, error: e instanceof Error ? e.message : String(e) });
        }
      });
    return () => {
      genRef.current += 1;
      void stopPronunciation();
    };
  }, [direction, stage, roundKey]);

  // „Neue Runde“ bzw. „Erneut versuchen“: Zustand zurücksetzen und den Plan über neue Generation frisch bauen.
  const restart = useCallback(() => {
    loadGen.current += 1;
    void stopPronunciation();
    setErledigt(0);
    setUebersprungen([]);
    setRoundGen((current) => current + 1);
  }, []);

  const plannedCardsCount = runde?.plan.find((part) => part.kind === 'cards')?.items ?? 0;
  const baseCards = useMemo(
    () => (runde ? runde.due.slice(0, plannedCardsCount) : []),
    [runde, plannedCardsCount]
  );
  const cardItems = useMemo(() => [...baseCards, ...requeuedCards], [baseCards, requeuedCards]);
  const effectivePlan = useMemo(
    () =>
      runde
        ? runde.plan.map((seg) =>
            seg.kind === 'cards' ? { ...seg, items: seg.items + requeuedCards.length } : seg
          )
        : [],
    [runde, requeuedCards.length]
  );
  const backlogCount = runde ? Math.max(0, runde.due.length - plannedCardsCount) : 0;

  // Die aktuelle Stelle im Strang: Segmente abarbeiten, bis der Zeiger passt. `position` ist der Index innerhalb
  // des Segments; hinter dem letzten Segment ist `segment` leer (Rundenende).
  const { segment, position, segIndex } = (() => {
    if (!runde) return { segment: undefined, position: 0, segIndex: 0 };
    let rest = erledigt;
    for (let i = 0; i < effectivePlan.length; i++) {
      const seg = effectivePlan[i];
      if (rest < seg.items) return { segment: seg, position: rest, segIndex: i };
      rest -= seg.items;
    }
    return { segment: undefined, position: 0, segIndex: effectivePlan.length };
  })();
  // Wörter der Kartenrunde: die ersten `items` fälligen Karten, so viele wie das Karten-Segment verwendet.
  const roundWordIds = useMemo(
    () => new Set(baseCards.map((item) => item.entry.id)),
    [baseCards]
  );
  // Die Mischbereiche üben die Wörter der Kartenrunde (fällige Wiederholungen
  // jeder Stufe eingeschlossen). Ohne Karten üben sie den Stoff der Stufe.
  const stageWordIds = useMemo(
    () => stage ? new Set(inStage(activeVocabularyFor(sprache), stage).map((entry) => entry.id)) : undefined,
    [sprache, stage]
  );
  const mixWordIds = roundWordIds.size > 0 ? roundWordIds : stageWordIds;

  if (loadError) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('round.loadFailedTitle')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('cards.assembleFailed', { message: loadError })}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.retry')} onPress={restart} />
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    );
  }

  if (!runde) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.assembling')}
      </ThemedText>
    );
  }

  const continueBacklog = () => {
    if (onContinueBacklog) {
      onContinueBacklog();
      return;
    }
    router.setParams({
      direction,
      mode: 'cards',
      waehlen: undefined,
      kapitel: undefined,
      bereich: undefined,
    });
  };

  if (!segment) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{t('round.done')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {/* Nur die Bereiche, die wirklich geübt wurden — übersprungene
              zählen nicht als erledigte Aufgaben. */}
          {t('round.summary', {
            items: runde.plan
              .filter((p) => !uebersprungen.includes(p.kind))
              .reduce((s, p) => s + p.items, 0),
            segments: runde.plan.filter((p) => !uebersprungen.includes(p.kind)).length,
          })}
        </ThemedText>
        {results.total > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('round.summaryResult', { correct: results.correct, total: results.total })}
          </ThemedText>
        ) : null}
        {uebersprungen.length > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('round.skippedNote', {
              areas: [...new Set(uebersprungen)]
                .map((kind) => t(SEGMENT_NAMEN[kind]))
                .join(', '),
            })}
          </ThemedText>
        ) : null}
        {backlogCount > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('round.backlogRemaining', { count: backlogCount })}
          </ThemedText>
        ) : null}
        <ThemedText type="small" themeColor="textSecondary">
          {t(runde.plan.some(p => !uebersprungen.includes(p.kind) && ['cards', 'diktat'].includes(p.kind)) ? 'round.note' : 'learning.noReviews')}
        </ThemedText>
        <View style={styles.actions}>
          {backlogCount > 0 ? (
            <ThemedButton label={t('round.backlogContinue')} onPress={continueBacklog} variant="primary" />
          ) : null}
          {/* Nach der Wiederholung geht es im Kapitel weiter (Startseite „Heute“). */}
          {onContinue ? (
            <ThemedButton
              label={onContinue.label}
              onPress={onContinue.onPress}
              variant={backlogCount > 0 ? undefined : 'primary'}
            />
          ) : null}
          <ThemedButton label={t('drill.newRound')} onPress={restart} />
          <ThemedButton label={t('common.back')} onPress={onExit} />
        </View>
      </ThemedView>
    );
  }

  // Segment auslassen: merken und den Zeiger hinter die restlichen Aufgaben des Segments setzen.
  const springeWeiter = () => {
    setUebersprungen((liste) => [...liste, segment.kind]);
    setErledigt(erledigt + (segment.items - position));
  };

  return (
    <>
      {/* Verlassen mitten in der Runde — die laufende Ansicht hatte nur
          „Bereich überspringen“, aber keinen Rückweg (en-UI-Befund 21.09.). */}
      <View style={styles.actions}>
        <ThemedButton label={t('common.back')} onPress={onExit} />
      </View>
      <View style={styles.headerRow}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('round.segment', { index: segIndex + 1, total: runde.plan.length })} ·{' '}
          {t(SEGMENT_NAMEN[segment.kind])} ·{' '}
          {t('drill.questionProgress', { index: position + 1, total: segment.items })}
        </ThemedText>
        <Pressable
          onPress={springeWeiter}
          accessibilityRole="button"
          accessibilityLabel={t('round.skipA11y')}
          style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('round.skip')}
          </ThemedText>
        </Pressable>
      </View>

      {segment.kind === 'cards' ? (
        <KartenSegment
          key={`cards:${roundKey}:${position}`}
          direction={direction}
          items={cardItems}
          position={position}
          isRepeat={position >= baseCards.length}
          onRated={(rating, ratedItem) => {
            const isRepeat = position >= baseCards.length;
            if (!isRepeat) {
              recordResult(rating !== 1);
              if (rating === 1) {
                setRequeued((prev) => {
                  const items = prev.key === roundKey ? prev.items : [];
                  if (items.some((entry) => entry.entry.id === ratedItem.entry.id)) return prev;
                  return { key: roundKey, items: [...items, ratedItem] };
                });
              }
            }
            setErledigt((value) => value + 1);
          }}
        />
      ) : segment.kind === 'hoeren' ? (
        <HoerenSegment
          key={`hoeren:${roundKey}`}
          sprache={sprache}
          direction={direction}
          onlyVocabIds={mixWordIds}
          anzahl={segment.items}
          position={position}
          onResult={recordResult}
          onAnswered={() => setErledigt((value) => value + 1)}
        />
      ) : segment.kind === 'satz' ? (
        <SatzSegment
          key={`satz:${roundKey}:${position}`}
          sprache={sprache}
          anchor={anchorOf(direction)}
          onlyVocabIds={mixWordIds}
          anzahl={segment.items}
          position={position}
          onResult={recordResult}
          onAnswered={() => setErledigt((value) => value + 1)}
        />
      ) : segment.kind === 'diktat' ? (
        <DiktatSegment
          key={`diktat:${roundKey}:${position}`}
          sprache={sprache}
          direction={direction}
          onlyVocabIds={mixWordIds}
          anzahl={segment.items}
          position={position}
          onResult={recordResult}
          onAnswered={() => setErledigt((value) => value + 1)}
        />
      ) : (
        <ShadowingSegment
          key={`shadowing:${roundKey}:${position}`}
          sprache={sprache}
          anchor={anchorOf(direction)}
          onlyVocabIds={mixWordIds}
          anzahl={segment.items}
          position={position}
          onDone={() => setErledigt((value) => value + 1)}
        />
      )}
    </>
  );
}

/* ---------- Karten ---------- */

/**
 * Karteikarten-Segment: zeigt die Karte an `position`, nach dem Aufdecken die vier FSRS-Bewertungen.
 * Jede Bewertung schreibt die Karte fort (`rateCard`) und meldet über `onRated` den nächsten Schritt.
 */
function KartenSegment({
  direction,
  items,
  position,
  isRepeat,
  onRated,
}: {
  direction: PairDirection;
  items: TodayRound['due'];
  position: number;
  isRepeat: boolean;
  onRated: (rating: Rating, item: TodayRound['due'][number]) => void;
}) {
  const { t } = useLocale();
  const themeColors = useTheme();
  const item = items[position];
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const ratingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  if (!item) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('cards.summaryIdle')}
      </ThemedText>
    );
  }

  // Ein Speicherfehler blockiert die Runde nicht (`catch`); Ref + `busy` verhindern doppeltes Bewerten derselben Karte.
  // Die einmalige Wiederholung nach „Nochmal“ schreibt FSRS nicht ein zweites Mal fort.
  const rate = async (rating: Rating) => {
    if (ratingRef.current || busy) return;
    ratingRef.current = true;
    setBusy(true);
    if (!isRepeat) {
      await rateCard(item.card, rating).catch(() => {});
    }
    if (!mountedRef.current) return;
    setBusy(false);
    onRated(rating, item);
  };

  return (
    <>
      {isRepeat ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('cards.repeatNote')}
        </ThemedText>
      ) : null}
      <Flashcard
        entry={item.entry}
        direction={direction}
        revealed={revealed}
        bridgeEntry={item.bridgeEntry}
      />
      {revealed ? (
        <View style={styles.ratings}>
          {RATINGS.map((rating) => (
            <Pressable
              key={rating}
              onPress={() => rate(rating)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('rating.a11y', { label: t(RATING_KEYS[rating]) })}
              style={({ pressed }) => [styles.ratingWrap, pressed && styles.pressed]}>
              <View
                style={[
                  styles.ratingButton,
                  { backgroundColor: themeColors[RATING_COLORS[rating].bg] },
                ]}>
                <ThemedText
                  type="small"
                  style={{ color: themeColors[RATING_COLORS[rating].text] }}>
                  {t(RATING_KEYS[rating])}
                </ThemedText>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <ThemedButton
          label={t('card.reveal')}
          onPress={() => setRevealed(true)}
          variant="primary"
        />
      )}
    </>
  );
}

/* ---------- Hören (Drill-Aufgaben derselben Engine) ---------- */

/**
 * Hör-Segment: eine Auswahlfrage aus der Drill-Engine (`buildDrillSession`), der Ton spielt automatisch.
 * Die Antwort geht nur ins Tagesprotokoll (und bei Wort-Drills ins Übungsgedächtnis), nie in FSRS.
 * Ohne Drill für die Sprache, ohne Fragen oder bei Fehler erscheint statt der Frage ein Hinweis zum Überspringen.
 */
function HoerenSegment({
  sprache,
  direction,
  onlyVocabIds,
  anzahl,
  position,
  onResult,
  onAnswered,
}: {
  sprache: SatzSprache;
  /** Die Lernrichtung der Runde — die Hörübung schreibt dieselben Karten fort. */
  direction: PairDirection;
  onlyVocabIds?: ReadonlySet<string>;
  anzahl: number;
  position: number;
  onResult: (correct: boolean) => void;
  onAnswered: () => void;
}) {
  const { t } = useLocale();
  const [fragen, setFragen] = useState<DrillQuestion[] | null>(null);
  const [leer, setLeer] = useState(false);

  // Sprachen ohne Wort-Hörübung (Definition) plant der Planer gar nicht erst;
  // ohne Drill wird unten ehrlich übersprungen.
  const drill = hoerDrillFuer(sprache);

  useEffect(() => {
    let cancelled = false;
    if (!drill) return;
    buildDrillSession({
      drill,
      language: sprache,
      direction,
      size: anzahl,
      onlyVocabIds,
      isEligible:
        drill === 'tone'
          ? (entry) => hasPronunciationClip({ text: entry.term, language: 'th', purpose: 'tone' })
          : undefined,
    })
      .then((session) => {
        if (cancelled) return;
        if (session.questions.length === 0) setLeer(true);
        else setFragen(session.questions);
      })
      .catch(() => {
        if (!cancelled) setLeer(true);
      });
    return () => {
      cancelled = true;
    };
  }, [drill, sprache, direction, anzahl, onlyVocabIds]);

  // `position % length`: Gibt es weniger Fragen als geplante Aufgaben, wiederholen sie sich reihum.
  const frage = fragen && fragen.length > 0 ? fragen[position % fragen.length] : null;

  if (!drill || leer) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.emptySkip')}
      </ThemedText>
    );
  }

  if (!frage) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('drill.assembling')}
      </ThemedText>
    );
  }

  return (
    <HoerenFrage
      key={`${position}:${frage.id}`}
      frage={frage}
      direction={direction}
      onResult={onResult}
      onAnswered={onAnswered}
    />
  );
}

/** Eine einzelne Hörfrage — über `key` je Position frisch eingehängt (kein Flash alter Antworten). */
function HoerenFrage({
  frage,
  direction,
  onResult,
  onAnswered,
}: {
  frage: DrillQuestion;
  direction: PairDirection;
  onResult: (correct: boolean) => void;
  onAnswered: () => void;
}) {
  const { t } = useLocale();
  const [chosen, setChosen] = useState<number | null>(null);
  const answeredRef = useRef(false);
  const nextRef = useRef(false);
  const playGen = useRef(0);

  const spiele = useCallback(() => {
    if (!frage.speak) return;
    const speak = frage.speak;
    const gen = ++playGen.current;
    // Dieselbe Quelle wie die Einzelübung: Ton-Fragen nur mit tongeprüftem Clip.
    const request = { text: speak.text, language: speak.language, purpose: frage.drill === 'tone' ? 'tone' as const : 'general' as const };
    void (async () => {
      try {
        if (!await hasPronunciationClip(request) && await isLanguageAvailable(speak.language) === false) {
          return;
        }
        if (gen !== playGen.current) return;
        await playPronunciationWithStatus(request);
      } catch {
        // Ohne Ton bleibt die Frage sichtbar — die Auswahl funktioniert.
      }
    })();
  }, [frage]);

  // Beim Erscheinen jeder Frage automatisch abspielen; beim Wechsel/Unmount laufende Wiedergabe abbrechen.
  useEffect(() => {
    spiele();
    const genRef = playGen;
    return () => {
      genRef.current += 1;
      void stopPronunciation();
    };
  }, [spiele]);

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">{t(DRILL_PROMPT_KEYS[frage.drill])}</ThemedText>
      {/* Töne hört man selten beim ersten Mal (Nutzertest 17.10.2026: die
          Runde spielte das Wort nur einmal ab). */}
      {frage.speak ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('drill.playAgainA11y')}
          onPress={spiele}
          style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
          <ThemedText type="smallBold" themeColor="accent">{t('drill.playAgain')}</ThemedText>
        </Pressable>
      ) : null}
      {frage.visible ? <ThemedText type="subtitle">{frage.visible}</ThemedText> : null}
      {frage.visibleRoman ? (
        <ThemedText type="small" themeColor="textSecondary">{frage.visibleRoman}</ThemedText>
      ) : null}
      {frage.visibleHint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {frage.visibleHint}
        </ThemedText>
      ) : null}
      {frage.visibleHintRoman ? (
        <ThemedText type="small" themeColor="textSecondary">{frage.visibleHintRoman}</ThemedText>
      ) : null}
      <View style={styles.options}>
        {frage.options.map((option, i) => (
          <Pressable
            key={`${option.label}:${i}`}
            onPress={() => {
              // Nur die erste Wahl zählt. Protokoll und Übungsgedächtnis, keine FSRS-Bewertung.
              if (answeredRef.current || chosen !== null) return;
              answeredRef.current = true;
              setChosen(i);
              const isCorrect = i === frage.correctIndex;
              onResult(isCorrect);
              void recordDrill(isCorrect, Date.now(), undefined, frage.drill, direction).catch(() => {});
              if (drillPracticesWords(frage.drill)) {
                void recordWordPractice(frage.vocabId, isCorrect).catch(() => {});
              }
            }}
            disabled={chosen !== null}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen === i, disabled: chosen !== null }}
            style={({ pressed }) => [styles.optionWrap, pressed && styles.pressed]}>
            <ThemedView type={optionFlaeche(chosen, i, frage.correctIndex)} style={styles.optionButton}>
              <ThemedText type="small" themeColor={optionSchrift(chosen, i, frage.correctIndex)}>
                {option.label}
              </ThemedText>
              {option.roman ? <ThemedText type="small" themeColor="textSecondary">{option.roman}</ThemedText> : null}
            </ThemedView>
          </Pressable>
        ))}
      </View>
      {chosen !== null ? <View style={styles.feedback}>
        <ThemedText type="smallBold" themeColor={chosen === frage.correctIndex ? 'success' : 'error'}>
          {chosen === frage.correctIndex ? t('drill.correct') : t('drill.wrong')}
        </ThemedText>
        <ThemedText type="small">{frage.solution}</ThemedText>
        {frage.solutionRoman && frage.solutionRoman !== frage.solution ? (
          <ThemedText type="small" themeColor="textSecondary">{frage.solutionRoman}</ThemedText>
        ) : null}
        {/* Bei der Ton-Frage steht hier „Ton: Fallend“ — die Lösung allein
            nannte den Ton nicht. */}
        {frage.explanation ? <ThemedText type="small" themeColor="textSecondary">{frage.explanation}</ThemedText> : null}
        <ThemedButton
          label={t('common.next')}
          onPress={() => {
            if (nextRef.current) return;
            nextRef.current = true;
            onAnswered();
          }}
          variant="primary"
        />
      </View> : null}
    </ThemedView>
  );
}

/**
 * Antwortflächen nach der Wahl: die richtige grün, eine falsche Wahl rot —
 * vorher wurde jede Wahl blau markiert, auch eine falsche (Nutzertest
 * 17.10.2026). Die Farbpaare sind die AA-geprüften der Bewertungsknöpfe.
 */
function optionFlaeche<T>(chosen: T | null, option: T, correct: T): ThemeColor {
  if (chosen === null) return 'backgroundSelected';
  if (option === correct) return 'rateGoodBg';
  return option === chosen ? 'rateAgainBg' : 'backgroundElement';
}

function optionSchrift<T>(chosen: T | null, option: T, correct: T): ThemeColor {
  if (chosen === null) return 'text';
  if (option === correct) return 'rateGoodText';
  return option === chosen ? 'rateAgainText' : 'textSecondary';
}

/* ---------- Satz bilden (Bedeutung → geprüfter Satz) ---------- */

/**
 * „Satz bilden“ als Zuordnung: Die Bedeutung wird gezeigt, aus vier Sätzen ist der passende zu wählen
 * (drei Ablenker aus den übrigen Aufgaben der Runde). Reine Selbstkontrolle: keine Speicherung, keine Bewertung.
 */
function SatzSegment({
  sprache,
  anchor,
  onlyVocabIds,
  anzahl,
  position,
  onResult,
  onAnswered,
}: {
  sprache: SatzSprache;
  /** Anker-/Bedeutungsseite der Richtung (21.09.2026). */
  anchor: UiLanguage;
  onlyVocabIds?: ReadonlySet<string>;
  anzahl: number;
  position: number;
  onResult: (correct: boolean) => void;
  onAnswered: () => void;
}) {
  const { t } = useLocale();
  const readingAidVisible = useReadingAid();
  // Nur Sätze mit gelieferter Bedeutung in der App-Sprache (24.10.2026).
  const stoff = useMemo(() => satzaufgabenFuer(sprache, anchor)
    .filter((task) => task.meaning && (!onlyVocabIds || onlyVocabIds.has(task.vocabId))), [sprache, anchor, onlyVocabIds]);
  const aufgaben = useMemo(
    () => satzAufgaben(stoff, anzahl, anzahl + sprache.length),
    [stoff, anzahl, sprache]
  );
  const aufgabe = aufgaben.length > 0 ? aufgaben[position % aufgaben.length] : null;
  const [chosen, setChosen] = useState<string | null>(null);
  const nextRef = useRef(false);

  // Antwortoptionen mit festem Seed (Position und Aufgabe), damit sie beim Neuzeichnen nicht umspringen.
  const optionen = useMemo(() => {
    if (!aufgabe) return [];
    const fremde = shuffled(
      aufgaben.filter((other) => other.id !== aufgabe.id).map((other) => other.text),
      seededRandom(position + aufgabe.id.length)
    ).slice(0, 3);
    return shuffled([aufgabe.text, ...fremde], seededRandom(position + 7)).map((label) => ({
      label,
      roman: aufgaben.find((task) => task.text === label)?.roman ?? '',
      correct: label === aufgabe.text,
    }));
  }, [aufgabe, aufgaben, position]);

  if (!aufgabe || optionen.length < 2) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.emptySkip')}
      </ThemedText>
    );
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">{t('round.satzPrompt')}</ThemedText>
      <ThemedText type="subtitle">{aufgabe.meaning ?? aufgabe.german}</ThemedText>
      <View style={styles.options}>
        {optionen.map((option, i) => (
          <Pressable
            key={`${option.label}:${i}`}
            onPress={() => {
              if (chosen !== null) return;
              setChosen(option.label);
              onResult(option.label === aufgabe.text);
            }}
            disabled={chosen !== null}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen === option.label, disabled: chosen !== null }}
            style={({ pressed }) => [styles.optionWrap, pressed && styles.pressed]}>
            <ThemedView type={optionFlaeche(chosen, option.label, aufgabe.text)} style={styles.optionButton}>
              <ThemedText type="small" themeColor={optionSchrift(chosen, option.label, aufgabe.text)}>
                {option.label}
              </ThemedText>
              {/* Die Umschrift in derselben Farbe wie der Satz: grau auf der
                  hervorgehobenen Fläche war kaum lesbar. */}
              {zeigtUmschrift(sprache) && readingAidVisible && option.roman ? (
                <ThemedText type="small" themeColor={chosen === null ? 'textSecondary' : optionSchrift(chosen, option.label, aufgabe.text)}>
                  {option.roman}
                </ThemedText>
              ) : null}
            </ThemedView>
          </Pressable>
        ))}
      </View>
      {chosen !== null ? <View style={styles.feedback}>
        <ThemedText type="smallBold" themeColor={chosen === aufgabe.text ? 'success' : 'error'}>
          {chosen === aufgabe.text ? t('drill.correct') : t('drill.wrong')}
        </ThemedText>
        <ThemedButton
          label={t('common.next')}
          onPress={() => {
            if (nextRef.current) return;
            nextRef.current = true;
            onAnswered();
          }}
          variant="primary"
        />
      </View> : null}
    </ThemedView>
  );
}

/* ---------- Diktat ---------- */

/**
 * Diktat-Segment: Satz anhören, eintippen, prüfen (`scoreDictation`). Bestanden wird die Karte des Worts
 * fortgeschrieben (fehlerfrei „Gut“, mit Abweichung „Schwer“); nicht Bestandenes ändert die Karte nicht.
 */
function DiktatSegment({
  sprache,
  direction,
  onlyVocabIds,
  anzahl,
  position,
  onResult,
  onAnswered,
}: {
  sprache: SatzSprache;
  direction: PairDirection;
  onlyVocabIds?: ReadonlySet<string>;
  anzahl: number;
  position: number;
  onResult: (correct: boolean) => void;
  onAnswered: () => void;
}) {
  const { t } = useLocale();
  const colors = useTheme();
  const readingAidVisible = useReadingAid();
  // Diktataufgaben des Stoffs; ein Ladefehler ergibt eine leere Liste (es erscheint dann der Überspringen-Hinweis).
  const tasks = useMemo(() => {
    try {
      return dictationTasksFor(sprache, direction)
        .filter((task) => !onlyVocabIds || onlyVocabIds.has(task.vocabId))
        .slice(0, Math.max(anzahl, 1));
    } catch {
      return [];
    }
  }, [sprache, direction, anzahl, onlyVocabIds]);
  const task = tasks.length > 0 ? tasks[position % tasks.length] : null;
  const [draft, setDraft] = useState('');
  const [score, setScore] = useState<DictationScore | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitInFlight = useRef(false);
  const submittedRef = useRef(false);
  const nextRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void stopPronunciation();
    };
  }, []);

  // Leer prüfen wertete als „nicht bestanden“ — wie im Rollenspiel gesperrt.
  const pruefen = () => {
    if (submitInFlight.current || submittedRef.current || busy || score !== null || !task || !draft.trim()) return;
    submitInFlight.current = true;
    submittedRef.current = true;
    setBusy(true);
    void (async () => {
      try {
        const config = dictationConfigFor(task.language);
        const nextScore = scoreDictation(draft, task.text, config);
        if (mountedRef.current) {
          setScore(nextScore);
          setPaletteOpen(false);
          onResult(nextScore.passed);
        }
        // Protokoll und Übungsgedächtnis immer; die FSRS-Karte nur bei bestandenem Diktat (siehe unten).
        await recordDrill(nextScore.passed, Date.now(), undefined, 'dictation', direction).catch(() => {});
        await recordWordPractice(task.vocabId, nextScore.passed).catch(() => {});
        if (nextScore.passed) {
          try {
            const card = await loadOrCreateCardState(task.vocabId, task.direction);
            // ratingForScore liefert bei `passed` immer 2 oder 3 — nie null.
            await rateCard(card, ratingForScore(nextScore)!);
          } catch {
            // Kartenschreiben darf die Runde nicht stoppen.
          }
        }
      } finally {
        submitInFlight.current = false;
        if (mountedRef.current) setBusy(false);
      }
    })();
  };

  if (!task) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.emptySkip')}
      </ThemedText>
    );
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">{t(dictationPromptKey(sprache))}</ThemedText>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('dictation.play')}
          onPress={() => {
            void playPronunciationWithStatus({
              text: task.text,
              language: task.language,
              purpose: 'sentence',
            }).catch(() => {});
          }}
          style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
          <ThemedText type="small" style={{ color: colors.accent }}>
            {t('dictation.play')}
          </ThemedText>
        </Pressable>
      </View>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={pruefen}
        {...ENTER_PRUEFT}
        editable={score === null && !busy}
        multiline
        accessibilityLabel={t('dictation.inputA11y')}
        style={[styles.input, { color: colors.text, borderColor: colors.borderSubtle }]}
      />
      {score === null && learningLanguage(task.language).palette !== null ? (
        <>
          <ThemedButton
            label={`${t('writing.paletteToggle')} · ${paletteOpen ? '−' : '+'}`}
            accessibilityState={{ expanded: paletteOpen }}
            onPress={() => setPaletteOpen((value) => !value)}
          />
          {paletteOpen ? (
            <LanguagePalette
              language={task.language}
              onInsert={(character) => setDraft((current) => current + character)}
            />
          ) : null}
        </>
      ) : null}
      {score === null ? (
        <ThemedButton label={t('dictation.check')} disabled={busy || !draft.trim()} onPress={pruefen} />
      ) : (
        // Die eigene Eingabe bleibt oben im Feld stehen; darunter Feedback,
        // Diff, Lösung, Umschrift und Bedeutung wie im eigenständigen Diktat.
        <View style={styles.feedback}>
          <ThemedText type="smallBold" themeColor={score.passed ? 'success' : 'error'}>
            {score.passed ? (score.exact ? t('drill.exact') : t('dictation.passed')) : t('dictation.failed')}
          </ThemedText>
          {score.message ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t(score.message.key, score.message.params)}
            </ThemedText>
          ) : null}
          <DiktatDiff
            diff={score.diff}
            successColor={colors.success}
            errorColor={colors.error}
            themeText={colors.text}
          />
          <ThemedText type="small">{task.text}</ThemedText>
          {zeigtUmschrift(sprache) && readingAidVisible && task.roman && task.roman !== task.text ? (
            <ThemedText type="small" themeColor="textSecondary">{task.roman}</ThemedText>
          ) : null}
          {/* Die Satzbedeutung in der Ankersprache, wie im eigenständigen Diktat. */}
          {task.meaning ? (
            <ThemedText type="small" themeColor="textSecondary">{task.meaning}</ThemedText>
          ) : null}
          <ThemedButton
            label={t('common.next')}
            onPress={() => {
              if (nextRef.current) return;
              nextRef.current = true;
              onAnswered();
            }}
            variant="primary"
          />
        </View>
      )}
    </ThemedView>
  );
}

/** Wort-/Zeichen-Diff für das Diktat-Segment in der Heutigen Runde. */
function DiktatDiff({
  diff,
  successColor,
  errorColor,
  themeText,
}: {
  diff: DictationDiffToken[];
  successColor: string;
  errorColor: string;
  themeText: string;
}) {
  const { t } = useLocale();
  const farbige = diff.filter((token) => token.status !== 'extra');
  const zuviel = diff.filter((token) => token.status === 'extra').map((token) => token.text.trim()).filter(Boolean);
  return (
    <View>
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
    </View>
  );
}

/* ---------- Shadowing (Mitsprechen ohne Messung) ---------- */

/**
 * Shadowing-Segment: Satz vorlesen lassen und mitsprechen. Es gibt keine Messung und keine Bewertung;
 * fehlt Clip und Stimme (`fehlt`), erscheint statt des Satzes ein Hinweis zum Überspringen.
 */
function ShadowingSegment({
  sprache,
  anchor,
  onlyVocabIds,
  anzahl,
  position,
  onDone,
}: {
  sprache: SatzSprache;
  /** Anker-/Bedeutungsseite der Richtung (21.09.2026). */
  anchor: UiLanguage;
  onlyVocabIds?: ReadonlySet<string>;
  anzahl: number;
  position: number;
  onDone: () => void;
}) {
  const { t } = useLocale();
  const readingAidVisible = useReadingAid();
  // Nur Sätze mit gelieferter Bedeutung in der App-Sprache (24.10.2026).
  const stoff = useMemo(() => satzaufgabenFuer(sprache, anchor)
    .filter((task) => task.meaning && (!onlyVocabIds || onlyVocabIds.has(task.vocabId))), [sprache, anchor, onlyVocabIds]);
  const aufgaben = useMemo(
    () => satzAufgaben(stoff, anzahl, anzahl * 2 + 31),
    [stoff, anzahl]
  );
  const aufgabe = aufgaben.length > 0 ? aufgaben[position % aufgaben.length] : null;
  const [fehlt, setFehlt] = useState(false);
  // Kurzfassung des Shadowing-Vergleichs (28.10.2026): nachsprechen,
  // aufnehmen, sich selbst und das Vorbild hören, erkannte Wörter.
  const capture = useMicrophoneCapture({ maxDurationMs: RUNDE_AUFNAHME_MS });
  const [aufgenommen, setAufgenommen] = useState<CapturedPcm | null>(null);
  const [verworfen, setVerworfen] = useState<CapturedPcm | null>(null);
  const aufnahme =
    aufgenommen ?? (capture.lastCapture && capture.lastCapture !== verworfen ? capture.lastCapture : null);
  const playGen = useRef(0);
  const nextRef = useRef(false);
  const aufnehmen = async () => {
    playGen.current += 1;
    setAufgenommen(null);
    setVerworfen(capture.lastCapture);
    capture.clear();
    await stopPronunciation();
    await capture.start();
  };
  const stoppen = async () => {
    const fertig = await capture.stop();
    if (fertig) setAufgenommen(fertig);
  };

  // Liefert, ob wirklich etwas abgespielt wurde; `false` (kein Clip, keine Stimme, Fehler) lässt das Segment ausfallen.
  const spiele = useCallback(async (gen: number): Promise<boolean> => {
    if (!aufgabe) return false;
    try {
      const request = { text: aufgabe.text, language: sprache, purpose: 'sentence' as const };
      if (!await hasPronunciationClip(request) && await isLanguageAvailable(sprache) === false) {
        return false;
      }
      if (gen !== playGen.current) return false;
      await playPronunciationWithStatus(request);
      return gen === playGen.current;
    } catch {
      return false;
    }
  }, [aufgabe, sprache]);

  useEffect(() => {
    if (!aufgabe) return;
    let cancelled = false;
    const genRef = playGen;
    const gen = ++genRef.current;
    void spiele(gen).then((played) => {
      if (!cancelled && gen === genRef.current && !played) setFehlt(true);
    });
    return () => {
      cancelled = true;
      genRef.current += 1;
      void stopPronunciation();
    };
  }, [aufgabe, spiele]);

  if (!aufgabe || fehlt) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.emptySkip')}
      </ThemedText>
    );
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">{t('mode.shadowing')}</ThemedText>
      <ThemedText type="subtitle">{aufgabe.text}</ThemedText>
      {zeigtUmschrift(sprache) && readingAidVisible && aufgabe.roman ? (
        <ThemedText type="small" themeColor="textSecondary">{aufgabe.roman}</ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {t('round.shadowNoteMic')}
      </ThemedText>
      <ThemedButton
        label={t('dictation.play')}
        disabled={capture.isRecording}
        onPress={() => {
          const gen = ++playGen.current;
          void spiele(gen).then((played) => {
            if (gen === playGen.current && !played) setFehlt(true);
          });
        }}
      />
      {capture.isRecording ? (
        <ThemedButton label={t('round.shadowStop', { seconds: Math.max(0, Math.ceil((RUNDE_AUFNAHME_MS - capture.elapsedMs) / 1000)) })} onPress={() => void stoppen()} />
      ) : (
        <ThemedButton label={t(aufnahme ? 'round.shadowRecordAgain' : 'round.shadowRecord')} onPress={() => void aufnehmen()} />
      )}
      {capture.error ? (
        <ThemedText type="small" themeColor="textSecondary">{t(MIC_ERROR_KEYS[capture.error.code])}</ThemedText>
      ) : null}
      {aufnahme ? <AufnahmeVergleich text={aufgabe.text} roman={aufgabe.roman} sprache={sprache} aufnahme={aufnahme} kompakt /> : null}
      <ThemedButton
        label={t('common.next')}
        disabled={capture.isRecording}
        onPress={() => {
          if (nextRef.current) return;
          nextRef.current = true;
          onDone();
        }}
      />
    </ThemedView>
  );
}

/** Aufnahmefenster in der Heutigen Runde. */
const RUNDE_AUFNAHME_MS = 12_000;

const styles = StyleSheet.create({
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
  ratings: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  ratingWrap: {
    flexGrow: 1,
    flexBasis: 0,
  },
  ratingButton: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  options: {
    gap: Spacing.two,
  },
  feedback: {
    gap: Spacing.one,
  },
  optionWrap: {
    flexShrink: 1,
  },
  optionButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two,
    minHeight: 60,
    textAlignVertical: 'top',
  },
  pressed: {
    opacity: 0.7,
  },
});
