import { inStage, LEARNING_STAGES, levelLabelKey, levelPartKey, STAGE_KEYS, stageForLevel, type LearningStage } from '@/lib/learning-stages';
import { LearningStagePicker } from '@/components/learning-stage-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { VocabEntry } from '@/data/vocab-types';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DrillRunner } from '@/components/drill-runner';
import { DictationRunner } from '@/components/dictation-runner';
import { Flashcard } from '@/components/flashcard';
import { CardTransition, GradientFill, GradientProgress, PressableScale, Reveal } from '@/components/fx';
import { ScreenScaffold } from '@/components/screen-scaffold';
import { CatalogLanguages } from '@/components/catalog-gate';
import { SpeakingRunner } from '@/components/speaking-runner';
import { SentenceRunner } from '@/components/sentence-runner';
import { ThemedButton } from '@/components/themed-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WordListRunner } from '@/components/word-list-runner';
import { WritingRunner } from '@/components/writing-runner';
import { Spacing, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { DrillId } from '@/lib/drills/types';
import { Rating } from '@/lib/fsrs/types';
import { TranslationKey, useLocale } from '@/lib/i18n';
import {
  directionForBridge,
  goalEndonym,
  goalLanguage,
  zielFuerDirection,
  zieleFuerBruecke,
  type Lernziel,
} from '@/lib/languages/goals';
import { learningLanguage } from '@/lib/languages/definitions';
import {
  anchorOf,
  isDeAnchored,
  isPairDirection,
  targetLanguageOf,
  type LanguageCode,
  type PairDirection,
} from '@/lib/languages/types';
import { LearnerProfile, loadProfile, setLanguage, setReviewSpot } from '@/lib/profile';
import { rateCard } from '@/lib/repository';
import { buildReviewQueue, directionLabel, ReviewItem } from '@/lib/review-session';
import {
  groupsForDirection,
  modeKey,
  modeLabel,
  modesForDirection,
  type Mode,
} from '@/lib/exercise-catalog';
import { WordSpeakingRunner } from '@/components/word-speaking-runner';
import { TodayRoundRunner } from '@/components/today-round-runner';
import { ProductionRunner } from '@/components/production-runner';
import { RoleplayRunner } from '@/components/roleplay-runner';
import { ReadingTextsRunner } from '@/components/reading-texts-runner';
import { AdvancedLessonRunner } from '@/components/advanced-lesson-runner';
import { ChapterGrammarRunner } from '@/components/chapter-grammar-runner';
import { ChapterCheckRunner } from '@/components/chapter-check-runner';
import { TempoRunner } from '@/components/tempo-runner';
import {
  checkKind,
  dueRecheck,
  saveCheckResult,
  scheduleFirstRecheck,
  type CheckKind,
  type CheckRecord,
} from '@/lib/chapter-recheck';
import { GrammarOverview } from '@/components/grammar-overview';
import { ChapterCycle, FoundationsCycle } from '@/components/chapter-cycle';
import { canDoKey } from '@/lib/can-do';
import {
  chapterSteps,
  defaultStage,
  loadChapterProgress,
  nextStepFor,
  type ChapterStep,
  type NextStep,
} from '@/lib/chapter-flow';
import { FoundationsRunner } from '@/components/foundations-runner';
import { ROUND_MINUTES } from '@/lib/today-round';
import { FOUNDATIONS_ID, foundationModesFor, foundationSteps, foundationsIntroKey, isFoundationMode } from '@/lib/foundations';
import { activeVocabularyFor } from '@/data/active-vocabulary';
import {
  finishChapter,
  markStepPractised,
  pickedStage,
  pickStage,
  type LearningChapter,
} from '@/lib/learning-path';
import { situationTranslation, type ConversationSituation } from '@/lib/conversation/types';

const RATINGS: Rating[] = [1, 2, 3, 4];

/** Bewertungsstufen als Übersetzungsschlüssel statt als deutsche Konstante. */
const RATING_KEYS: Record<Rating, TranslationKey> = {
  1: 'rating.again',
  2: 'rating.hard',
  3: 'rating.good',
  4: 'rating.easy',
};

/**
 * Fläche und Schriftfarbe je Bewertungsstufe als Theme-Token-Paar.
 *
 * WARUML ALS PAAR AUS DEM THEME: Die vier Farben sind als Paar auf AA
 * gerechnet (`rating-colors.test.ts`) — Fläche und Schrift allein eingesetzt
 * gelten die Kontraste nicht. Und WARUM ÜBERHAUPT FARBE: Alle vier Knöpfe in
 * einem Grau machten die häufigste Handlung der App unlesbar langsam zu
 * erfassen (UI-Review 2026-09-07); die Stufenfarbe ist die zweite, neben dem
 * Wort, Lesespur.
 */
const RATING_COLORS: Record<Rating, { bg: ThemeColor; text: ThemeColor }> = {
  1: { bg: 'rateAgainBg', text: 'rateAgainText' },
  2: { bg: 'rateHardBg', text: 'rateHardText' },
  3: { bg: 'rateGoodBg', text: 'rateGoodText' },
  4: { bg: 'rateEasyBg', text: 'rateEasyText' },
};

/**
 * Ist das eine Richtung, die es wirklich gibt?
 *
 * SEIT STUFE 1 ÜBER `isPairDirection`: Der Lern-Reiter validiert alle zwölf
 * Paare — Kreuzziele (etwa „Spanisch“ hinter `en_to_es`) sind über Adressen
 * und gemerkte Wahlen genauso erreichbar wie die de-geankerten Bestands-
 * richtungen. Die Laufzeitprüfung sitzt im Sprachmodell (`lib/languages/
 * types`), damit Profil, Auswahl und Screens dieselbe Schranke lesen.
 */

/** Fehlertext eines gescheiterten Ladevorgangs — wie im Fortschritts-Reiter. */
function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function parseMode(value: unknown, direction: PairDirection): Mode {
  // SEIT AE-66 ÜBER DIE MODESLISTE STATT EINZELNER LITERALE: `?mode=shadowing`
  // ist für jede Richtung gültig oder fällt auf Karteikarten zurück — auch ein
  // Alte oder ungültige Modus-Adressen landen auf der Lernübersicht. 'heute'
  // ist als Sammelmodus überall gültig.
  const modes: string[] = [
    ...modesForDirection(direction), ...foundationModesFor(direction), 'heute', 'path', 'kapitelCheck', 'grammatikRegeln',
  ];
  return typeof value === 'string' && modes.includes(value) ? (value as Mode) : 'path';
}

function ZurueckZurUebersicht() {
  const { t } = useLocale();
  const theme = useTheme();
  return (
    <Link href="/" asChild>
      <Pressable
        accessibilityRole="link"
        style={({ pressed }) => [styles.backLink, pressed && styles.backPressed]}>
        <View style={styles.backLinkRow}>
          <Ionicons name="arrow-back" size={15} color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {t('review.backToOverview')}
          </ThemedText>
        </View>
      </Pressable>
    </Link>
  );
}

export default function ReviewScreen() {
  const { t, uiLanguage } = useLocale();
  // `kapitel` (08.11.2026): die Startseite öffnet einen Kapitelschritt direkt.
  const params = useLocalSearchParams<{ direction?: string; mode?: string; waehlen?: string; kapitel?: string; bereich?: string }>();
  const router = useRouter();

  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadProfile()
      .then((loaded) => {
        if (!cancelled) setProfile(loaded);
      })
      .catch((e) => {
        if (!cancelled) setProfileError(messageOf(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Jede Wahl im Lernen-Reiter wird gemerkt (Phase 18).
   *
   * Nicht als „Standard", den man setzt und wieder aufhebt, sondern als
   * Lesezeichen: Beim nächsten Öffnen steht man wieder dort. Zurückgesetzt
   * wird es nur durch eine Zielwahl — die Geste „von vorn".
   *
   * Seit dem Sprach-Umbau JEDE Richtung — auch auf nicht-deutschen
   * Oberflächen bleibt der Stand über einen Neustart erhalten.
   */
  const remember = useCallback(async (direction: PairDirection | null, mode?: Mode) => {
    setProfile(await setReviewSpot(direction ? { direction, mode: mode ?? 'path' } : null));
  }, []);

  const open = useCallback(
    (direction: PairDirection, mode: Mode) => {
      router.setParams({
        direction,
        mode,
        waehlen: undefined,
        kapitel: undefined,
        bereich: undefined,
      });
    },
    [router]
  );

  if (profileError) {
    return (
      <ScreenScaffold szene="trauerkirsche" title={t('tabs.learn')} subtitle={t('review.subtitle')} headerAction={<ZurueckZurUebersicht />}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('common.loadFailed', { message: profileError })}
        </ThemedText>
      </ScreenScaffold>
    );
  }

  if (!profile) {
    return (
      <ScreenScaffold szene="trauerkirsche" title={t('tabs.learn')} subtitle={t('review.subtitle')} headerAction={<ZurueckZurUebersicht />}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('review.loadingProfile')}
        </ThemedText>
      </ScreenScaffold>
    );
  }

  const explicit = isPairDirection(params.direction) ? params.direction : null;
  // `waehlen=1` setzt der Wechsel-Knopf: die Auswahl muss auch dann erreichbar
  // bleiben, wenn ein Stand gemerkt ist - sonst waere er eine Einbahnstrasse.
  // `profile.review` traegt nur einen Stand der AKTUELLEN Sprache; darum
  // kuemmert sich `loadProfile`.
  const requested = explicit ?? profile.review?.direction ?? null;
  const direction = params.waehlen === '1' || !requested ? null : directionForBridge(uiLanguage, requested);

  if (!direction) {
    return (
      <DirectionPicker
        profile={profile}
        onPick={(picked) => {
          // Lernziel gewählt: Die Paarsprache gehört zum Ziel — `setLanguage`
          // wirft den alten gemerkten Stand weg, und der ReviewBody-Effekt
          // schreibt die neue Richtung sofort als Lesezeichen zurück (bei
          // Kreuzzielen verzichtet `remember` bewusst auf das Schreiben).
          // Ein Speicherfehler ändert nichts an der Adresse, die schon stimmt.
          void setLanguage(targetLanguageOf(picked))
            .then(setProfile)
            .catch(() => {});
          router.setParams({ direction: picked, waehlen: undefined, mode: undefined });
        }}
      />
    );
  }

  // Ohne ausdrücklichen Übungsmodus beginnt Lernen immer auf dem Lernpfad.
  const mode = parseMode(params.mode, direction);

  // Katalog je Lernsprache: Der Lernbereich startet erst mit geladener
  // Sprache (auch beim Direkteinstieg über `?direction=`); danach laufen alle
  // Sitzungen wie bisher synchron.
  return (
    <CatalogLanguages
      languages={[targetLanguageOf(direction)]}
      title={t('tabs.learn')}
      subtitle={t('review.subtitle')}
      headerAction={<ZurueckZurUebersicht />}>
      <ReviewBody
        key={direction}
        direction={direction}
        mode={mode}
        chapterParam={typeof params.kapitel === 'string' ? params.kapitel : null}
        onChapterResolved={() => router.setParams({ kapitel: undefined })}
        areaParam={typeof params.bereich === 'string' && /^\d+$/.test(params.bereich) ? Number(params.bereich) : null}
        onAreaResolved={() => router.setParams({ bereich: undefined })}
        onOpen={open}
        onSwitch={() => {
          remember(null);
          router.setParams({ direction: undefined, mode: undefined, waehlen: '1', kapitel: undefined, bereich: undefined });
        }}
        onRemember={remember}
        onExit={() => {
          // Ein expliziter Pfadmodus schließt auch direkte Übungsadressen.
          router.setParams({ direction, mode: 'path', kapitel: undefined });
        }}
      />
    </CatalogLanguages>
  );
}

/**
 * Der eigentliche Lernbereich — als eigene Komponente, damit der gemerkte
 * Stand in einem Effekt geschrieben werden kann.
 *
 * WARUM EIN EFFEKT UND NICHT DER KNOPFDRUCK: Man kommt auf drei Wegen hierher
 * — über die Übungsleiste, über eine Zielwahl in der Auswahl (auch die
 * Übersicht wählt Sprache und Richtung; der „Lernen"-Knopf ihrer Zeilen
 * navigiert mit der Richtung als Adresse direkt hierher) und über
 * eine Adresse mit `?direction=`. Am Knopf zu merken hätte nur den ersten Weg
 * erwischt; im Web-Build fiel genau das auf. Der Effekt hängt an dem, was
 * wirklich offen ist, und trifft damit alle drei.
 */
const EMPTY_LIST: string[] = [];
const EMPTY_PRACTISED: Record<string, string[]> = {};
const EMPTY_CHECKS: Record<string, CheckRecord> = {};

type ChaptersState = {
  direction: PairDirection;
  chapters: LearningChapter[];
  finished: string[];
  practised: Record<string, string[]>;
  checks: Record<string, CheckRecord>;
  error: string | null;
};

type PracticeContext = {
  mode: Mode;
  chapter: LearningChapter | null;
  foundations: boolean;
  writingPack: VocabEntry[] | null;
};

type PracticeState = PracticeContext & {
  prevMode?: Mode;
  prev?: PracticeContext | null;
};

function ReviewBody({
  direction,
  mode,
  chapterParam,
  onChapterResolved,
  areaParam,
  onAreaResolved,
  onOpen,
  onSwitch,
  onRemember,
  onExit,
}: {
  direction: PairDirection;
  mode: Mode;
  /** Kapitel aus der Adresse (`?kapitel=`), zu dem der geöffnete Schritt gehört. */
  chapterParam: string | null;
  onChapterResolved: () => void;
  /** Lernbereich aus der Adresse (`?bereich=`, „Frei üben“ auf der Startseite). */
  areaParam: number | null;
  onAreaResolved: () => void;
  onOpen: (direction: PairDirection, mode: Mode) => void;
  onSwitch: () => void;
  onRemember: (direction: PairDirection | null, mode?: Mode) => void;
  onExit: () => void;
}) {
  const { t, languageName, uiLanguage } = useLocale();
  const [openArea, setOpenArea] = useState<TranslationKey | null>(null);
  const [areaFocus, setAreaFocus] = useState(false);
  const clearAreaFocus = useCallback(() => setAreaFocus(false), []);
  const [practice, setPractice] = useState<PracticeState | null>(null);
  // Übergangs-Snapshot verwerfen, sobald `router.setParams` den Zielmodus geliefert hat,
  // damit ein späterer Deep-Link ohne `?kapitel=` keine alten Kapiteldaten erbt.
  if (practice && practice.prevMode !== undefined && practice.mode === mode) {
    setPractice({
      mode: practice.mode,
      chapter: practice.chapter,
      foundations: practice.foundations,
      writingPack: practice.writingPack,
    });
  }
  const activePractice: PracticeContext | null = practice
    ? practice.mode === mode
      ? practice
      : practice.prevMode === mode
        ? practice.prev ?? null
        : null
    : null;
  const practiceChapter = activePractice?.chapter ?? null;
  // Kapitel 0 ist kein Dialogkapitel — eigener Merker für „Weiter: …“.
  const foundationsPractice = activePractice?.foundations ?? false;
  const writingPack = activePractice?.writingPack ?? null;

  const [chaptersState, setChaptersState] = useState<ChaptersState | null>(null);
  const currentChapters = chaptersState?.direction === direction ? chaptersState : null;
  const chapters = currentChapters?.chapters ?? null;
  const finished = currentChapters?.finished ?? EMPTY_LIST;
  const practised = currentChapters?.practised ?? EMPTY_PRACTISED;
  const checks = currentChapters?.checks ?? EMPTY_CHECKS;
  const chapterError = currentChapters?.error ?? null;
  const [now, setNow] = useState(() => Date.now());
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const chapterWordIds = useMemo(
    () => practiceChapter ? new Set(practiceChapter.vocabulary.map((word) => word.id)) : undefined,
    [practiceChapter]
  );
  const sprache = targetLanguageOf(direction);
  // Für welche Richtung die Kapitel zuletzt vollständig geladen wurden.
  const chaptersDirection = useRef<PairDirection | null>(null);
  const chapterParamRef = useRef(chapterParam);
  const onChapterResolvedRef = useRef(onChapterResolved);
  useEffect(() => {
    chapterParamRef.current = chapterParam;
    onChapterResolvedRef.current = onChapterResolved;
  }, [chapterParam, onChapterResolved]);

  // Anfänger · Fortgeschritten · Profi (Nutzerwunsch 04.10.2026). Die Wahl
  // gilt seit 18.10.2026 für den ganzen Lern-Reiter — neue Karten, Übungen,
  // Heutige Runde — und bleibt je Lernsprache gespeichert. Ohne eigene Wahl
  // gilt die Stufe des nächsten offenen Kapitels.
  const [stagePick, setStagePick] = useState<{ language: LanguageCode; stage: LearningStage | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void pickedStage(sprache)
      .catch(() => null)
      .then((stage) => { if (!cancelled) setStagePick({ language: sprache, stage }); });
    return () => { cancelled = true; };
  }, [sprache]);
  const stageLoaded = stagePick?.language === sprache;
  const stage: LearningStage = defaultStage(chapters ?? [], finished, stageLoaded ? stagePick.stage : null);
  // Übungen starten erst mit feststehender Stufe — sonst bauten sie ihren
  // Stoff zweimal und zeigten kurz den falschen.
  const stageReady = stageLoaded && (stagePick.stage !== null || chapters !== null);
  const chooseStage = (value: LearningStage) => {
    setStagePick({ language: sprache, stage: value });
    void pickStage(sprache, value).catch(() => {});
  };
  // Kapitelübungen üben ihre Dialogwörter, gleich welcher Stufe; freie
  // Übungen nur den Stoff der gewählten Stufe.
  const freeStage = practiceChapter ? undefined : stage;

  const setChapterPractised = useCallback((chapterId: string, steps: string[]) => {
    setChaptersState((prev) => {
      if (!prev || prev.direction !== direction) return prev;
      return { ...prev, practised: { ...prev.practised, [chapterId]: steps } };
    });
  }, [direction]);

  const handleExit = useCallback(() => {
    setPractice(null);
    onExit();
  }, [onExit]);

  useEffect(() => {
    // Auch eine Übung, die über eine Adresse startet (Fortschritt → „Üben“),
    // braucht die Kapitel einmal: Ohne eigene Stufenwahl bestimmt das nächste
    // offene Kapitel die Stufe.
    if (mode !== 'path' && chaptersDirection.current === direction) return;
    let cancelled = false;
    void (async () => {
      try {
        const progress = await loadChapterProgress(direction);
        if (!cancelled) {
          chaptersDirection.current = direction;
          setNow(Date.now());
          setChaptersState({
            direction,
            chapters: progress.chapters,
            finished: progress.finished,
            practised: progress.practised,
            checks: progress.checks,
            error: null,
          });
        }
      } catch (error) {
        if (!cancelled) {
          chaptersDirection.current = direction;
          setNow(Date.now());
          setChaptersState((prev) => ({
            direction,
            chapters: prev?.direction === direction ? prev.chapters : [],
            finished: prev?.direction === direction ? prev.finished : [],
            practised: prev?.direction === direction ? prev.practised : {},
            checks: prev?.direction === direction ? prev.checks : {},
            error: messageOf(error),
          }));
          if (chapterParamRef.current) onChapterResolvedRef.current();
        }
      }
    })();
    return () => { cancelled = true; };
  }, [direction, mode]);
  useEffect(() => {
    // Die Heutige Runde ist ein Sammelmodus ohne gemerkten Stand — als
    // Lesezeichen bleibt die Lernübersicht, statt eine abgebrochene Runde.
    onRemember(direction, mode === 'heute' ? 'path' : mode);
    // `onRemember` ist bewusst nicht in der Liste: Es schreibt das Profil und
    // erzeugt dadurch eine neue Identitaet - mit ihm liefe der Effekt endlos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direction, mode]);

  // Zielname statt Richtungslabel (Nutzerentscheidung 2026-09-10). Für
  // Richtungen ohne Lernziel — en_to_de/es_to_de aus gemerkten Profilen oder
  // alten Adressen — fällt der ehrliche Richtungstext zurück.
  const ziel = zielFuerDirection(direction);

  // Einen Kapitelschritt öffnen und als geübt merken (Häkchen in der Liste).
  // `kapitelCheck` wird erst bei bestandenem Check abgehakt, nie beim bloßen Öffnen.
  const openChapterStep = (picked: Mode, chapter: LearningChapter) => {
    if (picked !== 'kapitelCheck') {
      void markStepPractised(direction, chapter.id, picked)
        .then((steps) => setChapterPractised(chapter.id, steps))
        .catch(() => {});
    }
    setPractice({
      mode: picked,
      prevMode: mode,
      prev: activePractice,
      chapter,
      foundations: false,
      writingPack: null,
    });
    onOpen(direction, picked);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const openFoundationStep = (picked: Mode) => {
    void markStepPractised(direction, FOUNDATIONS_ID, picked)
      .then((steps) => setChapterPractised(FOUNDATIONS_ID, steps))
      .catch(() => {});
    setPractice({
      mode: picked,
      prevMode: mode,
      prev: activePractice,
      chapter: null,
      foundations: true,
      writingPack: null,
    });
    onOpen(direction, picked);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  // Auch über eine Adresse (`?mode=zahlen`) gehört ein Kapitel-0-Modus zu Kapitel 0.
  const inFoundations = !practiceChapter && (foundationsPractice || isFoundationMode(mode));
  const steps = practiceChapter
    ? chapterSteps(direction, practiceChapter)
    : inFoundations ? foundationSteps(direction) : [];
  const stepIndex = steps.findIndex(([candidate]) => candidate === mode);
  const nextStep = stepIndex >= 0 ? steps[stepIndex + 1] : undefined;
  // Schritt 4 eines Kapitels ist seine Grammatik: Regeln der Szene, dann die Übung.
  const chapterGrammar = Boolean(practiceChapter && stepIndex === 3 && mode !== 'grammatikRegeln');

  // Ein Kapitel aus der Adresse (Startseite „Weiter lernen“) übernehmen,
  // sobald die Kapitel geladen sind — einmal, dann verschwindet der Parameter.
  const chapterKey = chapterParam && chapters !== null ? `${direction}:${mode}:${chapterParam}` : null;
  const [handledChapterKey, setHandledChapterKey] = useState<string | null>(null);
  if (chapterKey && chapters !== null && chapterKey !== handledChapterKey) {
    setHandledChapterKey(chapterKey);
    const chapter = chapters.find((item) => item.id === chapterParam);
    if (mode === 'path') {
      setSelectedChapterId(chapterParam);
    } else if (chapterParam === FOUNDATIONS_ID) {
      setPractice({ mode, chapter: null, foundations: true, writingPack: null });
    } else if (chapter) {
      setPractice({ mode, chapter, foundations: false, writingPack: null });
    }
  } else if (!chapterParam && handledChapterKey !== null) {
    setHandledChapterKey(null);
  }
  useEffect(() => {
    if (!chapterParam || chapters === null || chaptersDirection.current !== direction) return;
    let cancelled = false;
    const chapter = chapters.find((item) => item.id === chapterParam);
    if (mode !== 'path' && mode !== 'kapitelCheck') {
      if (chapterParam === FOUNDATIONS_ID) {
        void markStepPractised(direction, FOUNDATIONS_ID, mode)
          .then((saved) => { if (!cancelled) setChapterPractised(FOUNDATIONS_ID, saved); })
          .catch(() => {});
      } else if (chapter) {
        void markStepPractised(direction, chapter.id, mode)
          .then((saved) => { if (!cancelled) setChapterPractised(chapter.id, saved); })
          .catch(() => {});
      }
    }
    onChapterResolved();
    return () => { cancelled = true; };
    // Nur beim Laden der Kapitel oder einem neuen Parameter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterParam, chapters, direction]);
  const waitingForChapter = Boolean(chapterParam) && mode !== 'path';

  // „Frei üben“ (Startseite): den Bereich aufklappen und hinscrollen.
  const areaKey = areaParam !== null && mode === 'path' ? `${direction}:${areaParam}` : null;
  const [handledAreaKey, setHandledAreaKey] = useState<string | null>(null);
  if (areaKey && areaKey !== handledAreaKey) {
    setHandledAreaKey(areaKey);
    const group = groupsForDirection(direction)[areaParam!];
    if (group) {
      setOpenArea(group.label);
      setAreaFocus(true);
    }
  } else if (areaParam === null && handledAreaKey !== null) {
    setHandledAreaKey(null);
  }
  useEffect(() => {
    if (areaParam === null) return;
    onAreaResolved();
    // Nur bei einem neuen Parameter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaParam, direction]);

  // Wo es im Lernpfad weitergeht — für das Ende der Heutigen Runde.
  const upcoming: NextStep | null = chapters ? nextStepFor(direction, chapters, finished, practised, stage) : null;
  // Ohne geöffnetes Kapitel (z. B. nach Neuladen der Seite) prüft der Check
  // das gewählte oder das nächste offene Kapitel.
  // Ein fälliger Nachtest geht neuen Kapitelschritten vor (Festigen vor Neuem).
  const recheck = chapters ? dueRecheck(chapters, finished, checks, now) : null;
  const checkChapter = practiceChapter
    ?? chapters?.find((item) => item.id === selectedChapterId)
    ?? recheck
    ?? upcoming?.chapter
    ?? chapters?.find((item) => stageForLevel(item.situation.level) === stage && !finished.includes(item.id))
    ?? null;
  const continueWith = (next: NextStep) => {
    if (next.step && next.foundations) openFoundationStep(next.step[0]);
    else if (next.step && next.chapter) openChapterStep(next.step[0], next.chapter);
    else {
      setSelectedChapterId(next.chapterId);
      handleExit();
    }
  };
  const upcomingLabel = (next: NextStep) => next.step
    ? t('round.continueChapter', { step: t(next.step[1]) })
    : t('round.continueChapterOpen');

  // Abschluss eines Kapitels: über den Kapitel-Check oder ausdrücklich ohne ihn.
  const finishNow = async (chapterId: string) => {
    setFinishing(true);
    try {
      await finishChapter(direction, chapterId);
      const currentNow = Date.now();
      setNow(currentNow);
      // Auch ohne Check kommt nach drei Wochen ein Nachtest (Kapitel 0 hat keinen).
      const record = chapterId !== FOUNDATIONS_ID
        ? await scheduleFirstRecheck(direction, chapterId, currentNow)
        : null;
      const done = [...new Set([...finished, chapterId])];
      setChaptersState((prev) => {
        if (!prev || prev.direction !== direction) return prev;
        return {
          ...prev,
          finished: [...new Set([...prev.finished, chapterId])],
          checks: record ? { ...prev.checks, [chapterId]: record } : prev.checks,
          error: null,
        };
      });
      setSelectedChapterId(chapters?.find((item) => !done.includes(item.id))?.id ?? chapterId);
    } catch (error) {
      setChaptersState((prev) => ({
        direction,
        chapters: prev?.direction === direction ? prev.chapters : [],
        finished: prev?.direction === direction ? prev.finished : [],
        practised: prev?.direction === direction ? prev.practised : {},
        checks: prev?.direction === direction ? prev.checks : {},
        error: messageOf(error),
      }));
      throw error;
    } finally {
      setFinishing(false);
    }
  };

  // Ergebnis eines Kapitel-Checks oder Nachtests speichern.
  const saveCheck = async (chapterId: string, kind: CheckKind, passed: boolean) => {
    const currentNow = Date.now();
    const record = await saveCheckResult(direction, chapterId, kind, passed, currentNow);
    setNow(currentNow);
    const nextSteps = (kind === 'first' || kind === 'recheck') && passed
      ? await markStepPractised(direction, chapterId, 'kapitelCheck').catch(() => null)
      : null;
    setChaptersState((prev) => {
      if (!prev || prev.direction !== direction) return prev;
      return {
        ...prev,
        checks: record ? { ...prev.checks, [chapterId]: record } : prev.checks,
        finished: kind === 'first' && passed ? [...new Set([...prev.finished, chapterId])] : prev.finished,
        practised: nextSteps ? { ...prev.practised, [chapterId]: nextSteps } : prev.practised,
      };
    });
    if (kind === 'first' && passed) {
      const done = [...new Set([...finished, chapterId])];
      setSelectedChapterId(chapters?.find((item) => !done.includes(item.id))?.id ?? chapterId);
    }
    return record;
  };
  // Wörter bestandener Kapitel gelten in der Tempo-Runde als sicher.
  const passedChapterWords = useMemo(
    () => new Set((chapters ?? []).filter((item) => finished.includes(item.id)).flatMap((item) => item.vocabulary.map((word) => word.id))),
    [chapters, finished]
  );

  return (
    <ScreenScaffold szene="trauerkirsche"
      ruhig={mode !== 'path'}
      title={t('tabs.learn')}
      scrollRef={scrollRef}
      headerAction={<ZurueckZurUebersicht />}
      subtitle={
        ziel
          ? languageName(goalLanguage(ziel))
          : isDeAnchored(direction)
            ? directionLabel(direction, uiLanguage)
            : direction
      }>
      {mode === 'heute' ? (
        <>
          {chapterError ? <ThemedText type="small" themeColor="textSecondary">
            {t('common.loadFailed', { message: chapterError })}
          </ThemedText> : null}
          {stageReady ? <TodayRoundRunner
            key={`${direction}:${stage}`}
            direction={direction}
            stage={stage}
            onExit={handleExit}
            onContinue={recheck
              ? {
                  label: t('home.todayRecheck', { chapter: situationTranslation(recheck.situation, uiLanguage).title }),
                  onPress: () => openChapterStep('kapitelCheck', recheck),
                }
              : upcoming ? { label: upcomingLabel(upcoming), onPress: () => continueWith(upcoming) } : undefined}
          /> : null}
        </>
      ) : mode === 'path' ? (
        <>
          <LearnPath
            stage={stage}
            onStage={chooseStage}
            openArea={openArea}
            setOpenArea={setOpenArea}
            direction={direction}
            chapters={chapters}
            finished={finished}
            checks={checks}
            selectedChapterId={selectedChapterId}
            chapterError={chapterError}
            finishing={finishing}
            focusAreas={areaFocus}
            onAreasFocused={clearAreaFocus}
            scrollRef={scrollRef}
            onSelect={(id) => {
              setSelectedChapterId(id);
              scrollRef.current?.scrollTo({ y: 0, animated: true });
            }}
            onFinish={(chapterId) => void finishNow(chapterId).catch(() => {})}
            practised={practised}
            onOpenFoundation={openFoundationStep}
            onOpen={(picked, chapter) => {
              if (chapter) {
                openChapterStep(picked, chapter);
                return;
              }
              setPractice(null);
              onOpen(direction, picked);
            }}
          />
          <DirectionBar onSwitch={onSwitch} />
        </>
      ) : (
        <>
          {/* Ein Block statt drei Zeilen mit je eigenem Abstand: Auf 375 px lagen
              die Bewertungsknöpfe der Karteikarten sonst unter dem Rand
              (Nutzertest 17.10.2026). */}
          <View style={styles.exerciseHeader}>
            <View style={styles.exerciseActions}>
              <ThemedButton label={t('common.back')} onPress={handleExit} />
              {nextStep && (practiceChapter || inFoundations) ? (
                <ThemedButton
                  label={t('path.nextStep', { step: `${stepIndex + 2}. ${t(nextStep[1])}` })}
                  onPress={() => practiceChapter ? openChapterStep(nextStep[0], practiceChapter) : openFoundationStep(nextStep[0])}
                />
              ) : null}
            </View>
            <ThemedText type="smallBold">
              {t(chapterGrammar ? 'skill.grammatik' : modeKey(mode))}
              {practiceChapter ? ` · ${situationTranslation(practiceChapter.situation, uiLanguage).title}` : ''}
              {inFoundations ? ` · ${t('foundations.title')}` : ''}
            </ThemedText>
          </View>

          {chapterError ? <ThemedText type="small" themeColor="textSecondary">
            {t('common.loadFailed', { message: chapterError })}
          </ThemedText> : null}

          {!stageReady || waitingForChapter ? null : isFoundationMode(mode) ? (
        <FoundationsRunner key={`${direction}:${mode}`} mode={mode} direction={direction} onExit={handleExit} />
      ) : practiceChapter && chapterGrammar ? (
        <ChapterGrammarRunner
          key={`${direction}:${practiceChapter.id}:${mode}`}
          situation={practiceChapter.situation}
          direction={direction}
          // CHAPTER_GRAMMAR_MODES sind ausnahmslos Drill-Kennungen.
          drill={mode as DrillId}
          onExit={handleExit}
        />
      ) : mode === 'kapitelCheck' ? (
        checkChapter ? (
          <ChapterCheckRunner
            key={`${direction}:${checkChapter.id}`}
            chapter={checkChapter}
            direction={direction}
            kind={checkKind(finished.includes(checkChapter.id), checks[checkChapter.id], now)}
            record={checks[checkChapter.id] ?? null}
            onResult={(kind, passed) => saveCheck(checkChapter.id, kind, passed)}
            onNextChapter={handleExit}
            onExit={handleExit}
          />
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            {t(chapters === null ? 'round.assembling' : 'chapterCheck.empty')}
          </ThemedText>
        )
      ) : mode === 'grammatikRegeln' ? (
        <GrammarOverview
          key={`${direction}:${stage}`}
          direction={direction}
          chapters={chapters}
          finished={finished}
          practised={practised}
          checks={checks}
          stage={stage}
          onOpenChapter={(chapterId) => {
            setPractice(null);
            setSelectedChapterId(chapterId);
            onExit();
          }}
        />
      ) : mode === 'cards' ? (
        <CardSession
          direction={direction}
          onlyVocabIds={chapterWordIds}
          stage={freeStage}
          situation={practiceChapter?.situation}
          onWrite={(entries) => {
            setPractice({
              mode: 'writing',
              prevMode: mode,
              prev: activePractice,
              chapter: practiceChapter,
              foundations: false,
              writingPack: entries,
            });
            onOpen(direction, 'writing');
          }}
          onReveal={() => scrollRef.current?.scrollToEnd({ animated: true })}
          key={`${direction}:${practiceChapter?.id ?? freeStage ?? 'all'}`}
        />
      ) : mode === 'tempo' ? (
        <TempoRunner key={`${direction}:tempo`} direction={direction} passedChapterWords={passedChapterWords} onExit={handleExit} />
      ) : mode === 'wortliste' ? (
        <WordListRunner key={`${direction}:wortliste:${freeStage ?? 'all'}`} direction={direction} stage={freeStage} onExit={handleExit} />
      ) : mode === 'writing' ? (
        <WritingRunner
          key={`${direction}:writing:${practiceChapter?.id ?? (writingPack ? 'pack' : freeStage ?? 'all')}`}
          direction={direction}
          entries={writingPack ?? practiceChapter?.vocabulary}
          size={writingPack || practiceChapter ? 20 : undefined}
          stage={freeStage}
          onExit={handleExit}
        />
      ) : mode === 'advanced' ? (
        <AdvancedLessonRunner key={`${direction}:advanced`} direction={direction} onExit={handleExit} />
      ) : mode === 'dictation' ? (
        <DictationRunner
          key={`${direction}:dictation:${freeStage ?? 'all'}`}
          language={targetLanguageOf(direction)}
          direction={direction}
          stage={freeStage}
          onExit={handleExit}
        />
      ) : mode === 'shadowing' || mode === 'sentenceRepeat' || mode === 'sentenceListening' ? (
        <SentenceRunner
          key={`${direction}:${mode}:${practiceChapter?.id ?? freeStage ?? 'all'}`}
          mode={mode}
          language={targetLanguageOf(direction)}
          anchor={anchorOf(direction)}
          direction={direction}
          words={practiceChapter?.vocabulary}
          situation={practiceChapter?.situation}
          learningStage={freeStage}
          onExit={handleExit}
        />
      ) : mode === 'lesestoffe' ? (
        <ReadingTextsRunner key={`${direction}:${practiceChapter?.id ?? 'all'}`} direction={direction} situationId={practiceChapter?.id} showBack={false} onExit={handleExit} />
      ) : mode === 'sagen' ? (
        <ProductionRunner key={`${direction}:${freeStage ?? 'all'}`} direction={direction} stage={freeStage} onExit={handleExit} />
      ) : mode === 'rollenspiel' ? (
        <RoleplayRunner key={`${direction}:${practiceChapter?.id ?? 'all'}`} direction={direction} situationId={practiceChapter?.id} showBack={false} onExit={handleExit} />
      ) : mode === 'speaking' ? (
        // Thai: die gemessene Tonkontur-Übung (AE-48). Englisch/Spanisch:
        // Nachsprechen mit Musterlösung und ehrlicher Selbst-Einschätzung —
        // eine Kontur-Messung gibt es dort nicht, und behauptet wird keine.
        learningLanguage(targetLanguageOf(direction)).wordSpeaking === 'tone-contour' ? (
          <SpeakingRunner key={`${direction}:speaking:${freeStage ?? 'all'}`} direction={direction} stage={freeStage} onExit={handleExit} />
        ) : (
          <WordSpeakingRunner key={`${direction}:speaking:${freeStage ?? 'all'}`} direction={direction} stage={freeStage} onExit={handleExit} />
        )
      ) : (
        <DrillRunner
          drill={mode}
          direction={direction}
          language={targetLanguageOf(direction)}
          stage={freeStage}
          key={`${direction}:${mode}:${freeStage ?? 'all'}`}
          onExit={handleExit}
        />
      )}
          </>
      )}

      {/* Die Merkmal-Legende (Tonfarben etc.) ist hier bewusst ENTFERNT
          (Nutzerentscheidung 10.09.): Die Töne stehen bereits farbig an der
          Umschrift jeder Karte — der Extra-Kasten wiederholte sie nur. */}
    </ScreenScaffold>
  );
}

/**
 * Der Hauptknopf der Heutigen Runde (Schritt 2, 13.09.): gemischtes Üben —
 * fällige Karten, Hören, Satz bilden, Diktat, Shadowing in ~10 Minuten. Er
 * steht ÜBER der Übungsleiste, weil die Mischung der empfohlene Weg ist;
 * die Einzelübungen bleiben darunter voll erreichbar.
 */
function HeutigeRundeKnopf({ onPress }: { onPress: () => void }) {
  const { t } = useLocale();
  return (
    <ThemedButton
      label={t('round.cta', { minutes: ROUND_MINUTES })}
      accessibilityLabel={t('round.ctaA11y', { minutes: ROUND_MINUTES })}
      onPress={onPress}
    />
  );
}

function LearnPath({
  stage,
  onStage,
  direction,
  chapters,
  finished,
  checks,
  selectedChapterId,
  chapterError,
  finishing,
  onSelect,
  onFinish,
  onOpen,
  onOpenFoundation,
  openArea,
  setOpenArea,
  focusAreas,
  onAreasFocused,
  scrollRef,
  practised,
}: {
  stage: LearningStage;
  onStage: (stage: LearningStage) => void;
  direction: PairDirection;
  chapters: LearningChapter[] | null;
  finished: string[];
  checks: Record<string, CheckRecord>;
  practised: Record<string, string[]>;
  selectedChapterId: string | null;
  chapterError: string | null;
  finishing: boolean;
  onSelect: (chapterId: string) => void;
  onFinish: (chapterId: string) => void;
  onOpen: (mode: Mode, chapter?: LearningChapter) => void;
  onOpenFoundation: (mode: Mode) => void;
  openArea: TranslationKey | null;
  setOpenArea: (label: TranslationKey | null) => void;
  /** Von „Frei üben“ (Startseite): zu den Lernbereichen scrollen. */
  focusAreas: boolean;
  onAreasFocused: () => void;
  scrollRef: RefObject<ScrollView | null>;
}) {
  const { t, uiLanguage } = useLocale();
  const colors = useTheme();
  const areasRef = useRef<View>(null);
  // Erst wenn die Kapitel stehen: Vorher rutschen die Bereiche noch nach unten.
  useEffect(() => {
    if (!focusAreas || chapters === null) return;
    const timer = setTimeout(() => {
      const scroll = scrollRef.current;
      const inner = scroll?.getInnerViewNode?.();
      if (scroll && inner && areasRef.current) {
        areasRef.current.measureLayout(
          inner,
          (_x, y) => scroll.scrollTo({ y: Math.max(0, y - Spacing.three), animated: true }),
          () => {}
        );
      }
      onAreasFocused();
    }, 60);
    return () => clearTimeout(timer);
  }, [focusAreas, chapters, scrollRef, onAreasFocused]);
  const stageChapters = (chapters ?? []).filter((item) => stageForLevel(item.situation.level) === stage);
  // Wie viele Wörter der Stufe neue Karten und freie Übungen speisen.
  const stageWordCount = useMemo(
    () => inStage(activeVocabularyFor(targetLanguageOf(direction)), stage).length,
    [direction, stage]
  );
  const stageCounts = Object.fromEntries(LEARNING_STAGES.map((value) => [
    value, (chapters ?? []).filter((item) => stageForLevel(item.situation.level) === value).length,
  ])) as Record<LearningStage, number>;
  // Gleichnamige Kapitel (zweimal „Auf dem Wochenmarkt“) als Varianten kennzeichnen.
  const titelZaehler = new Map<string, number>();
  const titelVon = new Map(stageChapters.map((item) => {
    const titel = situationTranslation(item.situation, uiLanguage).title;
    // Einstieg und Aufbau stehen am Kapitel — gleicher Titel dort ist keine Variante.
    const schluessel = `${titel}|${item.situation.level}`;
    const nr = (titelZaehler.get(schluessel) ?? 0) + 1;
    titelZaehler.set(schluessel, nr);
    return [item.id, nr === 1 ? titel : `${titel}${t('conversation.variant', { count: nr })}`];
  }));
  const chapter = stageChapters.find((item) => item.id === selectedChapterId)
    ?? stageChapters.find((item) => !finished.includes(item.id))
    ?? stageChapters[0];
  const stufenText = (level: string) => `${t(levelLabelKey(level))} · ${t(levelPartKey(level))}`;
  const position = chapter ? stageChapters.findIndex((item) => item.id === chapter.id) + 1 : 0;
  const translated = chapter ? situationTranslation(chapter.situation, uiLanguage) : null;
  // Kapitel 0 „Grundlagen“ steht bei den Anfängern vor Kapitel 1 und ist das
  // nächste Kapitel, solange es nicht abgeschlossen und nichts anderes gewählt ist.
  const foundationsShown = stage === 'beginner';
  const foundationsDone = finished.includes(FOUNDATIONS_ID);
  const foundationsActive = foundationsShown && (selectedChapterId === FOUNDATIONS_ID
    || (!foundationsDone && !stageChapters.some((item) => item.id === selectedChapterId)));
  const foundationsIntro = t(foundationsIntroKey(direction));
  const chapterStepList: ChapterStep[] = chapter ? chapterSteps(direction, chapter) : [];
  const foundationStepList: ChapterStep[] = foundationSteps(direction);
  // Das Ziel des Kapitels als Kann-Aussage (Thema × Stufe).
  const goalKey = chapter ? canDoKey(chapter.situation.topic, stageForLevel(chapter.situation.level)) : null;

  return (
    <View style={styles.learnHome}>
      <LearningStagePicker
        value={stage}
        counts={stageCounts}
        onChange={onStage}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {stageWordCount > 0 ? t('path.stageWords', { count: stageWordCount }) : t('path.stageNoWords')}
      </ThemedText>
      {/* Das Kapitel als Lernzyklus (Entwurf B, 09.11.2026): steht direkt
          offen, ohne „Lektion öffnen“ dazwischen. */}
      {chapters === null ? <ThemedText type="small" themeColor="textSecondary">
        {t('round.assembling')}
      </ThemedText> : foundationsActive ? (
        <FoundationsCycle
          intro={foundationsIntro}
          steps={foundationStepList}
          practised={practised[FOUNDATIONS_ID] ?? []}
          done={foundationsDone}
          finishing={finishing}
          onOpen={onOpenFoundation}
          onFinish={() => onFinish(FOUNDATIONS_ID)}
        />
      ) : chapter && translated ? (
        <ChapterCycle
          key={chapter.id}
          caption={t('chapter.position', { index: position, total: stageChapters.length, level: stufenText(chapter.situation.level) })}
          title={titelVon.get(chapter.id) ?? translated.title}
          setting={translated.setting}
          goal={goalKey ? t('chapter.goal', { goal: t(goalKey) }) : null}
          steps={chapterStepList}
          practised={practised[chapter.id] ?? []}
          finished={finished.includes(chapter.id)}
          check={checks[chapter.id]}
          finishing={finishing}
          onOpen={(mode) => onOpen(mode, chapter)}
          onFinish={() => onFinish(chapter.id)}
        />
      ) : <ThemedText type="small" themeColor="textSecondary">
        {chapters && chapters.length > 0 ? t('path.stageEmpty', { stage: t(STAGE_KEYS[stage]) }) : t('conversation.noneForDirection')}
      </ThemedText>}

      {chapterError ? <ThemedText type="small" themeColor="textSecondary">
        {t('common.loadFailed', { message: chapterError })}
      </ThemedText> : null}

      <HeutigeRundeKnopf onPress={() => onOpen('heute')} />
      {/* „Frei üben“ auf der Startseite springt hierher und klappt den Bereich auf. */}
      <View ref={areasRef} style={styles.learnHome}>
        <ThemedText type="smallBold" themeColor="textSecondary">{t('path.areas')}</ThemedText>
        <ModeBar direction={direction} onPick={onOpen} expanded={openArea} setExpanded={setOpenArea} />
      </View>
      {stageChapters.length > 0 ? <>
        <ThemedText type="smallBold" themeColor="textSecondary">
          {t(STAGE_KEYS[stage])} · {t('chapter.doneCount', {
            done: stageChapters.filter((item) => finished.includes(item.id)).length,
            total: stageChapters.length,
          })}
        </ThemedText>
        <View style={styles.chapterList}>
          {foundationsShown ? <Pressable
            onPress={() => onSelect(FOUNDATIONS_ID)}
            accessibilityRole="button"
            accessibilityState={{ selected: foundationsActive }}
            style={({ pressed }) => pressed && styles.pressed}>
            <ThemedView type={foundationsActive ? 'backgroundSelected' : 'backgroundElement'} style={styles.chapterRow}>
              <View style={styles.skillText}>
                <ThemedText type="smallBold">{t('foundations.chapter')}</ThemedText>
                <ThemedText type="default">{t('foundations.title')}</ThemedText>
              </View>
              {foundationsDone
                ? <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                : <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />}
            </ThemedView>
          </Pressable> : null}
          {stageChapters.map((item, index) => {
            const label = titelVon.get(item.id) ?? situationTranslation(item.situation, uiLanguage).title;
            const current = !foundationsActive && item.id === chapter?.id;
            return <Pressable
              key={item.id}
              onPress={() => onSelect(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: current }}
              style={({ pressed }) => pressed && styles.pressed}>
              <ThemedView type={current ? 'backgroundSelected' : 'backgroundElement'} style={styles.chapterRow}>
                <View style={styles.skillText}>
                  <ThemedText type="smallBold">
                    {t('chapter.position', { index: index + 1, total: stageChapters.length, level: stufenText(item.situation.level) })}
                  </ThemedText>
                  <ThemedText type="default">{label}</ThemedText>
                </View>
                {finished.includes(item.id)
                  ? <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                  : <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />}
              </ThemedView>
            </Pressable>;
          })}
        </View>
      </> : null}
      {/* Die B1-Vertiefung gehört zu „Fortgeschritten“. */}
      {stage === 'experienced' ? <ThemedView type="backgroundElement" style={styles.pathHero}>
        <ThemedText type="smallBold" themeColor="accent">{t('advanced.title')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{t('advanced.intro')}</ThemedText>
        <ThemedButton label={t('path.open')} onPress={() => onOpen('advanced')} />
      </ThemedView> : null}
    </View>
  );
}

/**
 * Ohne gewähltes Ziel wird nicht gelernt. Die Lernziele folgen seit Stufe 1
 * der BRÜCKE (Nutzerentscheidung 2026-09-10): Die App-/Oberflächensprache
 * bestimmt, welche Ziele hier stehen — Brücke Deutsch sieht die vier
 * Bestandsziele, Brücken th/en/es ihre jeweiligen Paare. Jede Wahl setzt
 * Sprache UND Richtung in einem (`lib/languages/goals`); die internen Abläufe
 * bleiben richtungsbasiert — nur die Beschriftung zeigt das Ziel.
 */
function DirectionPicker({
  profile,
  onPick,
}: {
  profile: LearnerProfile;
  onPick: (direction: PairDirection) => void;
}) {
  const { t, languageName, uiLanguage } = useLocale();
  // Hervorheben, wo man gerade war — der gemerkte Stand, nicht der (hier
  // leere) Adressparameter. Gehört die gemerkte Richtung zu keinem Ziel
  // (en_to_de/es_to_de), bleibt keine Zeile hervorgehoben.
  const aktuell = profile.review?.direction ?? null;
  return (
    <ScreenScaffold szene="trauerkirsche" title={t('tabs.learn')} subtitle={t('review.pickSubtitle')} headerAction={<ZurueckZurUebersicht />}>
      <View role="radiogroup" accessibilityLabel={t('picker.chooseA11y')}>
        {zieleFuerBruecke(uiLanguage).map((ziel: Lernziel) => {
          const name = languageName(goalLanguage(ziel));
          const endonym = goalEndonym(ziel);
          const active = ziel.direction === aktuell;
          return (
            <Pressable
              key={ziel.direction}
              onPress={() => onPick(ziel.direction)}
              accessibilityRole="radio"
              accessibilityLabel={t('dashboard.cta', { direction: name })}
              aria-checked={active}
              style={({ pressed }) => pressed && styles.pressed}>
              <ThemedView
                type={active ? 'backgroundSelected' : 'backgroundElement'}
                style={styles.goalRow}>
                <ThemedText type="default" style={styles.goalName}>
                  {name}
                </ThemedText>
                {/* Bei Deutsch fallen Name und Endonym zusammen. */}
                {endonym !== name ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {endonym}
                  </ThemedText>
                ) : null}
              </ThemedView>
            </Pressable>
          );
        })}
      </View>
      {/* Merkmal-Legende ebenfalls entfernt (Nutzerentscheidung 10.09.) —
          sie erscheint weiterhin auf der Übersicht. */}
    </ScreenScaffold>
  );
}

/**
 * Fünf eigenständige Lernbereiche mit Übungen hinter einer kurzen Beschreibung.
 * Der aufgeklappte Bereich liegt im Lern-Bildschirm: Diese Leiste wird beim
 * Öffnen einer Übung abgebaut und war danach jedes Mal wieder zugeklappt
 * (Testlauf 16.10.2026).
 */
function ModeBar({ direction, onPick, expanded, setExpanded }: {
  direction: PairDirection;
  onPick: (mode: Mode) => void;
  expanded: TranslationKey | null;
  setExpanded: (label: TranslationKey | null) => void;
}) {
  const { t } = useLocale();
  const colors = useTheme();
  const descriptions = [
    'path.vocabulary',
    'path.listening',
    'path.literacy',
    'path.speaking',
    'path.grammar',
  ] as const;
  // Ein Symbol je Lernbereich im Verlaufs-Abzeichen (22.10.2026), in der
  // Reihenfolge der Beschreibungen oben.
  const icons = ['layers', 'headset', 'book', 'mic', 'extension-puzzle'] as const;

  return (
    <View style={styles.modeBar}>
      {groupsForDirection(direction).map((group, index) => {
        const open = expanded === group.label;
        return (
          <Reveal key={group.label} index={index}>
          <ThemedView type="backgroundElement" style={styles.skillCard}>
            <Pressable
              onPress={() => setExpanded(open ? null : group.label)}
              accessibilityRole="button"
              accessibilityLabel={t(group.label)}
              accessibilityState={{ expanded: open }}
              style={({ pressed }) => [styles.skillHeader, pressed && styles.pressed]}>
              <View style={styles.skillIcon}>
                <GradientFill radius={20} />
                <Ionicons name={icons[index] ?? 'sparkles'} size={20} color={colors.gradientText} />
              </View>
              <View style={styles.skillText}>
                <ThemedText type="smallBold">{t(group.label)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{t(descriptions[index])}</ThemedText>
              </View>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
            </Pressable>
            {open ? (
              <View style={styles.skillModes}>
                {group.modes.map((candidate) => (
                  <ThemedButton key={candidate} label={modeLabel(candidate, t)} onPress={() => onPick(candidate)} />
                ))}
              </View>
            ) : null}
            {index === 0 && !open ? (
              <View style={styles.skillModes}>
                <ThemedButton label={t('mode.cards')} onPress={() => onPick('cards')} />
                <ThemedButton label={t('mode.wortliste')} onPress={() => onPick('wortliste')} />
                <ThemedButton label={t('mode.tempo')} onPress={() => onPick('tempo')} />
              </View>
            ) : null}
          </ThemedView>
          </Reveal>
        );
      })}
    </View>
  );
}

/**
 * Zurück zur Sprach- und Richtungsauswahl.
 *
 * SEIT PHASE 18 NUR NOCH EIN KNOPF. Daneben stand „☆ Als Standard merken" —
 * das Gegenstück zur Standard-Lernrichtung aus AE-17. Seit der Reiter sich
 * ohnehin merkt, wo man war, gibt es nichts mehr zu setzen; geblieben ist der
 * Weg zurück, damit der gemerkte Stand keine Einbahnstraße wird.
 */
function DirectionBar({ onSwitch }: { onSwitch: () => void }) {
  const { t } = useLocale();
  return (
    <View style={styles.directionBar}>
      <Pressable
        onPress={onSwitch}
        accessibilityRole="button"
        accessibilityLabel={t('review.switchA11y')}
        style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('review.switch')}
        </ThemedText>
      </Pressable>
    </View>
  );
}

function CardSession({
  direction,
  onlyVocabIds,
  stage,
  situation,
  onWrite,
  onReveal,
}: {
  direction: PairDirection;
  onlyVocabIds?: ReadonlySet<string>;
  /** Neue Karten nur aus dieser Stufe; fällige Wiederholungen aus allen. */
  stage?: LearningStage;
  situation?: ConversationSituation;
  onWrite: (entries: VocabEntry[]) => void;
  /** Nach dem Aufdecken: die Bewertungsknöpfe in Sicht holen (375 px). */
  onReveal?: () => void;
}) {
  const { t } = useLocale();
  const colors = useTheme();
  const [queueState, setQueueState] = useState<{
    direction: PairDirection;
    onlyVocabIds: ReadonlySet<string> | undefined;
    stage: LearningStage | undefined;
    reloadKey: number;
    queue: ReviewItem[] | null;
    error: string | null;
    runde: number;
  } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const ratingInFlight = useRef(false);
  const loadRunRef = useRef(0);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const [rated, setRated] = useState(0);
  const [again, setAgain] = useState(0);
  // Karten bis zu dieser Stelle sind die fällige Runde; dahinter hängen die
  // „Nochmal“-Karten zur Wiederholung in derselben Runde (Nutzertest
  // 17.10.2026: sie kamen erst am nächsten Tag wieder). Die Wiederholung
  // schreibt FSRS NICHT ein zweites Mal fort — die Karte ist schon bewertet.
  const isQueueCurrent =
    queueState !== null &&
    queueState.direction === direction &&
    queueState.onlyVocabIds === onlyVocabIds &&
    queueState.stage === stage &&
    queueState.reloadKey === reloadKey;
  const queue = isQueueCurrent ? queueState.queue : null;
  const queueError = isQueueCurrent ? queueState.error : null;
  const runde = isQueueCurrent ? queueState.runde : 0;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (revealTimerRef.current !== null) {
        clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = ++loadRunRef.current;
    buildReviewQueue(direction, undefined, undefined, onlyVocabIds, stage)
      .then((items) => {
        if (cancelled || run !== loadRunRef.current) return;
        const due = items.slice(0, 20);
        setIndex(0);
        setRevealed(false);
        setRated(0);
        setAgain(0);
        setSaveError(null);
        setQueueState({
          direction,
          onlyVocabIds,
          stage,
          reloadKey,
          queue: due,
          error: null,
          runde: due.length,
        });
      })
      .catch((e) => {
        if (cancelled || run !== loadRunRef.current) return;
        setIndex(0);
        setRevealed(false);
        setRated(0);
        setAgain(0);
        setSaveError(null);
        setQueueState({
          direction,
          onlyVocabIds,
          stage,
          reloadKey,
          queue: null,
          error: messageOf(e),
          runde: 0,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [direction, onlyVocabIds, stage, reloadKey]);

  const rate = useCallback(
    async (rating: Rating) => {
      if (ratingInFlight.current || !queue) return;
      const item = queue[index];
      if (!item) return;
      const wiederholung = index >= runde;
      const run = loadRunRef.current;

      if (revealTimerRef.current !== null) {
        clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
      ratingInFlight.current = true;
      setBusy(true);
      setSaveError(null);
      try {
        if (!wiederholung) {
          await rateCard(item.card, rating);
          if (!mountedRef.current || run !== loadRunRef.current) return;
          setRated((value) => value + 1);
          if (rating === 1) setAgain((value) => value + 1);
        }
        if (!mountedRef.current || run !== loadRunRef.current) return;
        if (rating === 1) {
          setQueueState((current) =>
            current && current.queue ? { ...current, queue: [...current.queue, item] } : current
          );
        }
        setIndex((value) => value + 1);
        setRevealed(false);
      } catch (error) {
        if (!mountedRef.current || run !== loadRunRef.current) return;
        setSaveError(messageOf(error));
      } finally {
        if (run === loadRunRef.current) {
          ratingInFlight.current = false;
          if (mountedRef.current) setBusy(false);
        }
      }
    },
    [queue, index, runde]
  );

  const restart = useCallback(() => {
    if (revealTimerRef.current !== null) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    ratingInFlight.current = false;
    setBusy(false);
    setSaveError(null);
    setIndex(0);
    setRevealed(false);
    // Zähler zurück: Sonst stand nach „Erneut prüfen“ ohne fällige Karten
    // wieder „Sitzung beendet“ mit den alten Zahlen — als täte der Knopf nichts.
    setRated(0);
    setAgain(0);
    setReloadKey((value) => value + 1);
  }, []);

  if (queueError) {
    return (
      <ThemedView type="backgroundElement" style={styles.summary}>
        <ThemedText type="smallBold">{t('cards.loadFailedTitle')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('cards.assembleFailed', { message: queueError })}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.retry')} onPress={restart} />
        </View>
      </ThemedView>
    );
  }

  if (!queue) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('cards.assembling')}
      </ThemedText>
    );
  }

  const item = queue[index];

  if (!item) {
    return (
      <ThemedView type="backgroundElement" style={styles.summary}>
        <ThemedText type="smallBold">{rated > 0 ? t('cards.done') : t('cards.nothingDue')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {rated > 0
            ? t('cards.summaryRated', { rated, again })
            : t('cards.summaryIdle')}
        </ThemedText>
        <View style={styles.actions}>
          <ThemedButton label={t('common.recheck')} onPress={restart} />
          {rated > 0 ? <ThemedButton
            label={t('mode.writing')}
            onPress={() => onWrite([...new Map(queue.map((item) => [item.entry.id, item.entry])).values()])}
            variant="primary"
          /> : null}
        </View>
      </ThemedView>
    );
  }

  return (
    <>
      <View style={styles.progressBlock}>
        {/* Schiene vor Text (UI-Review 2026-09-07): Fortschritt ist eine
            Fläche, die man im Augenblick erfasst, kein Satz, den man liest.
            Füllstand VOR der Bewertung — `index` Karten sind geschafft, die
            aktuelle zählt erst, wenn sie bewertet ist. */}
        <GradientProgress value={index / queue.length} />
        <ThemedText type="small" themeColor="textSecondary">
          {t('cards.progress', { index: index + 1, total: queue.length })}
        </ThemedText>
        {index >= runde ? (
          <ThemedText type="small" themeColor="textSecondary">{t('cards.repeatNote')}</ThemedText>
        ) : null}
      </View>

      <CardTransition cardKey={`${index}:${item.entry.id}`} revealed={revealed}>
        <Flashcard
          entry={item.entry}
          direction={direction}
          revealed={revealed}
          bridgeEntry={item.bridgeEntry}
          situation={situation}
        />
      </CardTransition>

      {revealed ? (
        <View style={styles.ratings}>
          {RATINGS.map((rating) => (
            <PressableScale
              key={rating}
              onPress={() => rate(rating)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('rating.a11y', { label: t(RATING_KEYS[rating]) })}
              style={styles.ratingWrap}>
              {/* Fläche und Schrift als Token-PAAR aus dem Theme — die
                  Kontraste gelten nur als Paar (siehe RATING_COLORS). */}
              <View
                style={[
                  styles.ratingButton,
                  { backgroundColor: colors[RATING_COLORS[rating].bg] },
                ]}>
                <ThemedText type="smallBold" style={{ color: colors[RATING_COLORS[rating].text] }}>
                  {t(RATING_KEYS[rating])}
                </ThemedText>
              </View>
            </PressableScale>
          ))}
        </View>
      ) : (
        <ThemedButton
          label={t('card.reveal')}
          accessibilityLabel={t('card.revealA11y')}
          onPress={() => {
            setRevealed(true);
            // Erst nach dem Layout der Bewertungsreihe scrollen.
            if (revealTimerRef.current !== null) clearTimeout(revealTimerRef.current);
            revealTimerRef.current = setTimeout(() => {
              revealTimerRef.current = null;
              onReveal?.();
            }, 50);
          }}
          variant="primary"
        />
      )}
      {saveError ? <ThemedText type="small" themeColor="textSecondary">
        {t('common.loadFailed', { message: saveError })}
      </ThemedText> : null}
    </>
  );
}

const styles = StyleSheet.create({
  learnHome: {
    gap: Spacing.three,
  },
  exerciseHeader: {
    gap: Spacing.two,
  },
  exerciseActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  pathHero: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  chapterList: {
    gap: Spacing.one,
  },
  chapterRow: {
    minHeight: 64,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sentenceParts: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  sentencePart: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
    gap: Spacing.half,
  },
  exampleWord: {
    fontWeight: '700',
    textAlign: 'center',
  },
  skillCard: {
    borderRadius: Spacing.three,
    padding: Spacing.two,
    gap: Spacing.one,
  },
  skillIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skillHeader: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.two,
    gap: Spacing.two,
  },
  skillText: {
    flex: 1,
    gap: Spacing.half,
  },
  skillModes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    padding: Spacing.one,
  },
  /**
   * Mindestgroesse eines Tippziels. WCAG 2.2 verlangt in 2.5.8 (AA) 24x24
   * CSS-Pixel; Apple und Google empfehlen 44 bzw. 48. Gemessen wurde im
   * Web-Build, dass reine Textknoepfe nur 20 Pixel hoch waren - also unter der
   * Norm. 44 ist der bequeme Wert und kostet hier nichts.
   */
  tapTarget: {
    minHeight: 44,
    justifyContent: 'center',
  },
  /** Rückweg zur Übersicht — dezente Zeile über dem Titel, volle Tipphöhe. */
  backLink: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  backLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: Spacing.one,
  },
  backPressed: {
    opacity: 0.7,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
  },
  goalName: {
    fontWeight: '700',
    flexShrink: 1,
  },
  modeBar: {
    flexDirection: 'column',
    gap: Spacing.two,
  },
  directionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  /**
   * Schiene und Kartezaehler eng beieinander (8 statt der Spaltenluecke von
   * 24): Sie sind zusammen die Fortschrittszeile des Mockups — erst die
   * Fläche, darunter die kleine Zahl.
   */
  progressBlock: {
    gap: Spacing.two,
  },
  ratings: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  ratingWrap: {
    // Vier gleiche Viertel statt flexBasis 110: auf einem 360-dp-Telefon
    // brachen 4×110 + Lücken die Zeile in ein 2×2-Raster um.
    flexGrow: 1,
    flexBasis: 0,
  },
  ratingButton: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  summary: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
});
