import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { LanguagePalette } from './character-palette';
import { ThemedButton } from './themed-button';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { activeVocabularyFor } from '@/data/active-vocabulary';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { playPronunciationWithStatus, stopPronunciation } from '@/lib/audio';
import { buildChapterCheck, CHECK_PASS, checkPassed, writeQuestionSolution, type CheckQuestion } from '@/lib/chapter-check';
import { daysUntilRecheck, type CheckKind, type CheckRecord } from '@/lib/chapter-recheck';
import { createCardState } from '@/lib/fsrs/fsrs';
import type { Rating } from '@/lib/fsrs/types';
import { useLocale } from '@/lib/i18n';
import { zeigtUmschrift } from '@/lib/languages/definitions';
import { targetLanguageOf, type PairDirection } from '@/lib/languages/types';
import type { LearningChapter } from '@/lib/learning-path';
import { saveReadingAid, useReadingAid } from '@/lib/reading-aid';
import { rateCard } from '@/lib/repository';
import { recordWordPractice } from '@/lib/word-practice';
import { compareWriting, type WritingVerdict } from '@/lib/writing/compare';

type Answer = { question: CheckQuestion; correct: boolean; userAnswer: string };

/**
 * Der Kapitel-Check (08.11.2026, `lib/chapter-check.ts`): Wörter und Sätze
 * des Kapitels, zwei Wörter selbst geschrieben. Beim ersten Mal heißt
 * bestanden abgeschlossen; danach kommt er als Nachtest wieder
 * (`lib/chapter-recheck.ts`), dazwischen ist er ein Übungsdurchgang ohne
 * Folgen. Die beiden freien Schreibfragen melden an FSRS (falsch = 1,
 * richtig = 3, nie 4); Auswahl- und Satzfragen berühren FSRS nicht.
 */
export function ChapterCheckRunner({
  chapter,
  direction,
  kind,
  record,
  onResult,
  onNextChapter,
  onExit,
}: {
  chapter: LearningChapter;
  direction: PairDirection;
  /** Erster Durchgang, fälliger Nachtest oder Übung. */
  kind: CheckKind;
  /** Der gespeicherte Stand (nächster Nachtest), falls es einen gibt. */
  record: CheckRecord | null;
  /** Speichert das Ergebnis; liefert den neuen Stand. */
  onResult: (kind: CheckKind, passed: boolean) => Promise<CheckRecord | null>;
  onNextChapter: () => void;
  onExit: () => void;
}) {
  const { t, uiLanguage, languageName } = useLocale();
  const theme = useTheme();
  // Die Aussaat bleibt je Versuch fest: Lädt der Bildschirm das Kapitel neu
  // (neues Objekt, gleicher Inhalt), entstehen dieselben Fragen.
  const [seed, setSeed] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  // Die Art des Durchgangs steht beim Start fest — nach dem Bestehen wäre
  // das Kapitel sonst mitten im Ergebnis schon ein „Übungsdurchgang“.
  const [runKind, setRunKind] = useState<CheckKind>(kind);
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [verdict, setVerdict] = useState<WritingVerdict | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [saved, setSaved] = useState<'idle' | 'saving' | 'done' | 'failed'>('idle');
  const [savedRecord, setSavedRecord] = useState<CheckRecord | null>(null);
  // Ref-Sperren gegen doppelte Antwort-/Weiter-Taps und parallele Speicherläufe.
  const answeredRef = useRef<string | null>(null);
  const advancedRef = useRef<string | null>(null);
  const answersRef = useRef<Answer[]>([]);
  const savingRef = useRef(false);
  const saveGenRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      saveGenRef.current += 1;
    };
  }, []);
  const target = targetLanguageOf(direction);
  const readingAid = useReadingAid();
  const hasReadingAid = zeigtUmschrift(target);
  const questions = useMemo(
    () => buildChapterCheck(chapter, direction, uiLanguage, seed, activeVocabularyFor(target)),
    [chapter, direction, uiLanguage, seed, target]
  );
  const question = started ? questions[index] : undefined;
  const correct = answers.filter((entry) => entry.correct).length;
  const passed = checkPassed(correct, questions.length);
  const over = started && index >= questions.length;
  const answered = question?.kind === 'write' ? verdict !== null : chosen !== null;

  const saveResult = useCallback((activeKind: CheckKind, didPass: boolean) => {
    // Nichts zu speichern: ein Übungsdurchgang oder ein erster Versuch, der nicht reichte.
    if (activeKind === 'practice' || (activeKind === 'first' && !didPass)) {
      setSaved('done');
      return;
    }
    if (savingRef.current) return;
    const gen = ++saveGenRef.current;
    savingRef.current = true;
    setSaved('saving');
    onResult(activeKind, didPass).then(
      (nextRec) => {
        if (!mountedRef.current || saveGenRef.current !== gen) return;
        setNow(Date.now());
        setSavedRecord(nextRec);
        setSaved('done');
      },
      () => {
        if (mountedRef.current && saveGenRef.current === gen) setSaved('failed');
      }
    ).finally(() => {
      if (saveGenRef.current === gen) savingRef.current = false;
    });
  }, [onResult]);

  const remember = (entry: CheckQuestion, right: boolean, userAnswer: string) => {
    answersRef.current = [...answersRef.current, { question: entry, correct: right, userAnswer }];
    setAnswers(answersRef.current);
    if (entry.vocabId) void recordWordPractice(entry.vocabId, right).catch(() => {});
  };
  const choose = (optionIndex: number) => {
    if (!question || answered || answeredRef.current === question.id) return;
    answeredRef.current = question.id;
    setChosen(optionIndex);
    remember(question, optionIndex === question.correctIndex, question.options[optionIndex] ?? '');
  };
  const submit = () => {
    if (!question?.writing || answered || answeredRef.current === question.id) return;
    answeredRef.current = question.id;
    const result = compareWriting(draft, { language: question.writing.language, targets: question.writing.targets });
    const typed = draft.trim() || '—';
    setVerdict(result);
    remember(question, result.correct, typed);
    if (question.kind === 'write' && question.vocabId) {
      const rating: Rating = result.correct ? 3 : 1;
      void rateCard(createCardState(question.vocabId, direction), rating).catch(() => {});
    }
  };
  const next = () => {
    if (!question || advancedRef.current === question.id) return;
    advancedRef.current = question.id;
    const nextIndex = index + 1;
    setChosen(null);
    setDraft('');
    setVerdict(null);
    setPaletteOpen(false);
    setIndex(nextIndex);
    if (nextIndex >= questions.length) {
      const totalCorrect = answersRef.current.filter((entry) => entry.correct).length;
      saveResult(runKind, checkPassed(totalCorrect, questions.length));
    }
  };
  const restart = () => {
    const ts = Date.now();
    saveGenRef.current += 1;
    savingRef.current = false;
    answeredRef.current = null;
    advancedRef.current = null;
    answersRef.current = [];
    setSeed((value) => value + 1);
    setNow(ts);
    setRunKind(kind);
    setIndex(0);
    setChosen(null);
    setDraft('');
    setVerdict(null);
    setPaletteOpen(false);
    setAnswers([]);
    setSaved('idle');
    setSavedRecord(null);
  };

  const nextRecheckLine = (from: CheckRecord | null) => from ? (
    <ThemedText type="small" themeColor="textSecondary">
      {t('chapterCheck.nextRecheck', { days: daysUntilRecheck(from, now) })}
    </ThemedText>
  ) : null;

  const readingAidToggle = hasReadingAid ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(readingAid ? 'readingAid.hide' : 'readingAid.show')}
      accessibilityState={{ checked: readingAid }}
      onPress={() => { void saveReadingAid(!readingAid).catch(() => {}); }}
      style={({ pressed }) => [styles.aidToggle, pressed && styles.pressed]}>
      <Ionicons name={readingAid ? 'eye-off-outline' : 'eye-outline'} size={16} color={theme.textSecondary} />
      <ThemedText type="small" themeColor="textSecondary">
        {t(readingAid ? 'readingAid.hide' : 'readingAid.show')}
      </ThemedText>
    </Pressable>
  ) : null;

  const formatPrompt = (missed: CheckQuestion) =>
    !missed.writing && readingAid && missed.roman && missed.roman !== missed.prompt
      ? `${missed.prompt} (${missed.roman})`
      : missed.prompt;
  const formatSolution = (missed: CheckQuestion) =>
    missed.writing
      ? writeQuestionSolution(missed, readingAid)
      : missed.options[missed.correctIndex];

  if (questions.length === 0) {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="small">{t('chapterCheck.empty')}</ThemedText>
        <ThemedButton label={t('common.back')} onPress={onExit} />
      </ThemedView>
    );
  }

  if (!started) {
    const percent = Math.round(CHECK_PASS * 100);
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">
          {t(runKind === 'recheck' ? 'chapterCheck.recheckTitle' : 'chapterCheck.title')}
        </ThemedText>
        <ThemedText type="small">
          {runKind === 'recheck'
            ? t('chapterCheck.recheckIntro', { count: questions.length, percent })
            : runKind === 'practice'
              ? t('chapterCheck.practiceIntro')
              : t('chapterCheck.intro', { count: questions.length, percent })}
        </ThemedText>
        {runKind === 'practice' ? nextRecheckLine(record) : null}
        <ThemedButton label={t('chapterCheck.start')} onPress={() => setStarted(true)} variant="primary" />
      </ThemedView>
    );
  }

  if (over) {
    const wrong = answers.filter((entry) => !entry.correct);
    const recheckFailed = runKind === 'recheck' && !passed;
    const message = runKind === 'practice'
      ? t('chapterCheck.practiceDone')
      : runKind === 'recheck'
        ? t(passed ? 'chapterCheck.recheckPassed' : 'chapterCheck.recheckFailed')
        : t(passed ? 'chapterCheck.passed' : 'chapterCheck.failed');
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.resultHead}>
          <Ionicons
            name={passed ? 'checkmark-circle' : 'refresh-circle'}
            size={28}
            color={passed ? theme.success : theme.textSecondary}
          />
          <ThemedText type="smallBold">
            {t('chapterCheck.score', { correct, total: questions.length })}
          </ThemedText>
        </View>
        <ThemedText type="small">{message}</ThemedText>
        {nextRecheckLine(runKind === 'practice' ? record : savedRecord)}
        {readingAidToggle}
        {saved === 'failed' ? (
          <View style={styles.mistakes}>
            <ThemedText type="small" themeColor="error">{t('chapterCheck.saveFailed')}</ThemedText>
            <ThemedButton label={t('common.retry')} onPress={() => saveResult(runKind, passed)} />
          </View>
        ) : null}
        {wrong.length > 0 ? (
          <View style={[styles.mistakes, recheckFailed && [styles.recheckFocus, { borderLeftColor: theme.error }]]}>
            <ThemedText
              type={recheckFailed ? 'smallBold' : 'small'}
              themeColor={recheckFailed ? 'error' : 'textSecondary'}>
              {t(recheckFailed ? 'chapterCheck.recheckFocus' : 'drill.mistakesTitle')}
            </ThemedText>
            {wrong.map(({ question: missed, userAnswer }) => (
              <View key={missed.id} style={styles.mistakeItem}>
                <ThemedText type={recheckFailed ? 'smallBold' : 'small'}>
                  {`${formatPrompt(missed)} — ${formatSolution(missed)}`}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('chapterCheck.yourAnswer', { answer: userAnswer })}
                </ThemedText>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.row}>
          {runKind === 'first' && passed ? (
            <ThemedButton
              label={t('chapterCheck.nextChapter')}
              onPress={onNextChapter}
              variant="primary"
              disabled={saved === 'saving'}
            />
          ) : !passed ? (
            <ThemedButton
              label={t('chapterCheck.retry')}
              onPress={restart}
              variant="primary"
              disabled={saved === 'saving'}
            />
          ) : null}
          <ThemedButton
            label={t('common.back')}
            onPress={onExit}
            variant={runKind !== 'first' && passed ? 'primary' : undefined}
            disabled={saved === 'saving'}
          />
        </View>
      </ThemedView>
    );
  }

  if (!question) return null;
  const writing = question.writing;
  return (
    <>
      <View style={styles.headerRow}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('chapterCheck.progress', { index: index + 1, total: questions.length })}
        </ThemedText>
        {readingAidToggle}
      </View>
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">
          {question.kind === 'write'
            ? t('chapterCheck.writePrompt', { language: languageName(target) })
            : t(question.kind === 'word' ? 'chapterCheck.wordPrompt' : 'chapterCheck.sentencePrompt')}
        </ThemedText>
        <View style={styles.prompt}>
          <ThemedText type="subtitle" style={styles.center}>{question.prompt}</ThemedText>
          {readingAid && question.roman ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>{question.roman}</ThemedText>
          ) : null}
          {question.kind !== 'write' ? <ListenButton key={question.id} question={question} direction={direction} /> : null}
        </View>

        {writing ? (
          <>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={submit}
              editable={!answered}
              placeholder={t('writing.inputA11y')}
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              // Die Rechtschreibhilfe würde genau die Fehler wegkorrigieren, um die es geht.
              spellCheck={false}
              accessibilityLabel={t('writing.inputA11y')}
              style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
            />
            {!answered ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: paletteOpen }}
                  onPress={() => setPaletteOpen((value) => !value)}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t('writing.paletteToggle')} · {paletteOpen ? '−' : '+'}
                  </ThemedText>
                </Pressable>
                {paletteOpen ? (
                  <LanguagePalette language={writing.language} onInsert={(character) => setDraft((value) => value + character)} />
                ) : null}
                <ThemedButton label={t('writing.check')} onPress={submit} />
              </>
            ) : null}
            {verdict ? (
              <View style={styles.mistakes}>
                <ThemedText type="smallBold" themeColor={verdict.correct ? 'success' : 'error'}>
                  {verdict.exact ? t('drill.exact') : verdict.correct ? t('drill.correct') : t('drill.wrong')}
                </ThemedText>
                {verdict.message ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {t(verdict.message.key, verdict.message.params)}
                    {verdict.article ? ` ${t('writing.correctArticle', { article: verdict.article })}` : ''}
                  </ThemedText>
                ) : null}
                <ThemedText type="small">{writeQuestionSolution(question, readingAid)}</ThemedText>
                {!verdict.correct ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {t('chapterCheck.yourAnswer', { answer: draft.trim() || '—' })}
                  </ThemedText>
                ) : null}
              </View>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.options}>
              {question.options.map((option, optionIndex) => {
                const isChosen = chosen === optionIndex;
                const isCorrect = optionIndex === question.correctIndex;
                const border = answered && isCorrect ? theme.success : answered && isChosen ? theme.error : undefined;
                return (
                  <Pressable
                    key={`${question.id}:${optionIndex}`}
                    onPress={() => choose(optionIndex)}
                    disabled={answered}
                    accessibilityRole="button"
                    accessibilityLabel={option}
                    accessibilityState={{ selected: isChosen, disabled: answered }}
                    style={({ pressed }) => [styles.optionWrap, pressed && styles.pressed]}>
                    <ThemedView
                      type={isChosen ? 'backgroundSelected' : 'background'}
                      style={[styles.option, border ? { borderColor: border } : null]}>
                      <ThemedText type="small" style={styles.center}>{option}</ThemedText>
                    </ThemedView>
                  </Pressable>
                );
              })}
            </View>
            {chosen !== null ? (
              <View style={styles.mistakes}>
                <ThemedText type="smallBold" themeColor={chosen === question.correctIndex ? 'success' : 'error'}>
                  {chosen === question.correctIndex ? t('drill.correct') : t('drill.wrong')}
                </ThemedText>
                {chosen !== question.correctIndex ? (
                  <>
                    <ThemedText type="small">{question.options[question.correctIndex]}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('chapterCheck.yourAnswer', { answer: question.options[chosen] })}
                    </ThemedText>
                  </>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </ThemedView>
      {answered ? <ThemedButton label={t('common.next')} onPress={next} variant="primary" /> : null}
    </>
  );
}

/** Wort oder Satz anhören — Sätze spielen beim Erscheinen einmal von selbst. */
function ListenButton({ question, direction }: { question: CheckQuestion; direction: PairDirection }) {
  const { t } = useLocale();
  const theme = useTheme();
  const played = useRef(false);
  const play = useCallback(() => {
    playPronunciationWithStatus({
      text: question.prompt,
      language: targetLanguageOf(direction),
      purpose: question.kind === 'sentence' ? 'sentence' : 'vocabulary',
    }).catch(() => {
      // Eine stumme Ausgabe darf den Check nicht abbrechen.
    });
  }, [question.prompt, question.kind, direction]);
  useEffect(() => {
    if (played.current || question.kind !== 'sentence') return;
    played.current = true;
    play();
  }, [play, question.kind]);
  useEffect(() => () => { void stopPronunciation(); }, []);
  return (
    <Pressable
      onPress={play}
      accessibilityRole="button"
      accessibilityLabel={t('chapterCheck.listen')}
      style={({ pressed }) => pressed && styles.pressed}>
      <ThemedView type="backgroundSelected" style={styles.listen}>
        <Ionicons name="volume-high" size={16} color={theme.text} />
        <ThemedText type="smallBold">{t('chapterCheck.listen')}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  prompt: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  listen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
    borderRadius: Spacing.three,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    fontSize: 18,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  optionWrap: {
    flexGrow: 1,
    flexBasis: 140,
  },
  option: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  resultHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  aidToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.one,
  },
  mistakes: {
    gap: Spacing.one,
  },
  mistakeItem: {
    gap: 2,
  },
  recheckFocus: {
    borderLeftWidth: 3,
    paddingLeft: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
