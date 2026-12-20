import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';

import { ThemedButton } from './themed-button';
import { TodayRoundRunner } from './today-round-runner';
import { activeVocabularyFor } from '@/data/active-vocabulary';
import { dictationTasksFor } from '@/lib/dictation/tasks';
import { buildDrillSession } from '@/lib/drills/session';
import { createCardState } from '@/lib/fsrs/fsrs';
import { translate } from '@/lib/i18n';
import { rateCard } from '@/lib/repository';
import { buildTodayRound, type TodayRound } from '@/lib/today-round';

const mockSetParams = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ setParams: mockSetParams }),
}));
jest.mock('./flashcard', () => ({
  Flashcard: ({ entry }: { entry: { id: string; term: string } }) => {
    const React = jest.requireActual<typeof import('react')>('react');
    const RN = jest.requireActual<typeof import('react-native')>('react-native');
    return React.createElement(RN.Text, { testID: 'flashcard-term' }, entry.term);
  },
}));
jest.mock('@/lib/today-round', () => ({
  ...jest.requireActual('@/lib/today-round'),
  buildTodayRound: jest.fn(),
}));
jest.mock('@/lib/repository', () => ({
  rateCard: jest.fn(async () => ({})),
  loadOrCreateCardState: jest.fn(),
}));
jest.mock('@/lib/audio', () => ({
  ...jest.requireActual('@/lib/audio'),
  hasPronunciationClip: jest.fn(async () => false),
  isLanguageAvailable: jest.fn(async () => false),
  playPronunciationWithStatus: jest.fn(async () => {}),
  stopPronunciation: jest.fn(async () => {}),
}));
jest.mock('@/lib/review-log', () => ({
  ...jest.requireActual('@/lib/review-log'),
  recordDrill: jest.fn(async () => ({})),
}));
jest.mock('@/lib/word-practice', () => ({
  recordWordPractice: jest.fn(async () => {}),
}));
jest.mock('@/lib/drills/session', () => ({
  buildDrillSession: jest.fn(),
}));
jest.mock('@/lib/dictation/tasks', () => ({
  ...jest.requireActual('@/lib/dictation/tasks'),
  dictationTasksFor: jest.fn(() => []),
}));
jest.mock('@/hooks/use-microphone-capture', () => ({
  useMicrophoneCapture: () => ({
    isRecording: false,
    elapsedMs: 0,
    lastCapture: null,
    error: null,
    start: jest.fn(async () => {}),
    stop: jest.fn(async () => null),
    clear: jest.fn(),
  }),
}));

function makeItem(index: number) {
  const entry = activeVocabularyFor('th')[index];
  return {
    entry,
    card: {
      ...createCardState(entry.id, 'de_to_th', 1_000),
      state: 'review' as const,
      difficulty: 5,
      stability: 2,
      due: 500,
      lastReview: 0,
      reps: 1,
    },
    bridgeEntry: null,
  };
}

function findButton(renderer: ReactTestRenderer, label: string) {
  return renderer.root.findAllByType(ThemedButton).find((n) => n.props.label === label);
}

function findRatingButton(renderer: ReactTestRenderer, ratingKey: 'rating.again' | 'rating.hard' | 'rating.good' | 'rating.easy') {
  const a11y = translate('en', 'rating.a11y', { label: translate('en', ratingKey) });
  return renderer.root.findAll(
    (n) => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === a11y && typeof n.props.onPress === 'function'
  )[0];
}

function cardTerm(renderer: ReactTestRenderer) {
  return renderer.root.find((n) => n.props.testID === 'flashcard-term').props.children as string;
}

beforeEach(() => {
  jest.clearAllMocks();
});

it('re-queues rating === 1 cards once without second rateCard and summarizes first-try results', async () => {
  const itemA = makeItem(0);
  const itemB = makeItem(1);
  const round: TodayRound = {
    plan: [{ kind: 'cards', items: 2 }],
    due: [itemA, itemB],
  };
  jest.mocked(buildTodayRound).mockResolvedValueOnce(round);

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<TodayRoundRunner direction="de_to_th" onExit={jest.fn()} />);
  });

  // Karte A: "Nochmal" (rating 1) → wird einmalig ans Ende eingereiht.
  expect(cardTerm(renderer)).toBe(itemA.entry.term);
  await act(async () => { findButton(renderer, translate('en', 'card.reveal'))!.props.onPress(); });
  await act(async () => { await findRatingButton(renderer, 'rating.again')!.props.onPress(); });
  expect(rateCard).toHaveBeenCalledTimes(1);
  expect(rateCard).toHaveBeenLastCalledWith(itemA.card, 1);

  // Karte B: "Gut" (rating 3).
  expect(cardTerm(renderer)).toBe(itemB.entry.term);
  await act(async () => { findButton(renderer, translate('en', 'card.reveal'))!.props.onPress(); });
  await act(async () => { await findRatingButton(renderer, 'rating.good')!.props.onPress(); });
  expect(rateCard).toHaveBeenCalledTimes(2);
  expect(rateCard).toHaveBeenLastCalledWith(itemB.card, 3);

  // Wiederholung von Karte A: Hinweis sichtbar, erneut rating 1 → kein zweites rateCard, keine Endlosschleife.
  expect(cardTerm(renderer)).toBe(itemA.entry.term);
  expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'cards.repeatNote'));
  await act(async () => { findButton(renderer, translate('en', 'card.reveal'))!.props.onPress(); });
  await act(async () => { await findRatingButton(renderer, 'rating.again')!.props.onPress(); });
  expect(rateCard).toHaveBeenCalledTimes(2);

  // Rundenende: 1 von 2 saß sicher, kein Backlog.
  const endText = JSON.stringify(renderer.toJSON());
  expect(endText).toContain(translate('en', 'round.done'));
  expect(endText).toContain(translate('en', 'round.summaryResult', { correct: 1, total: 2 }));
  expect(endText).not.toContain(translate('en', 'round.backlogContinue'));

  await act(async () => renderer.unmount());
});

it('shows backlog notice and opens pure card review via router.setParams or onContinueBacklog', async () => {
  const itemA = makeItem(0);
  const itemB = makeItem(1);
  const itemC = makeItem(2);
  const round: TodayRound = {
    plan: [{ kind: 'cards', items: 1 }],
    due: [itemA, itemB, itemC],
  };
  jest.mocked(buildTodayRound).mockResolvedValueOnce(round);

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<TodayRoundRunner direction="de_to_th" onExit={jest.fn()} />);
  });
  await act(async () => { findButton(renderer, translate('en', 'card.reveal'))!.props.onPress(); });
  await act(async () => { await findRatingButton(renderer, 'rating.good')!.props.onPress(); });

  const endText = JSON.stringify(renderer.toJSON());
  expect(endText).toContain(translate('en', 'round.backlogRemaining', { count: 2 }));
  const continueBtn = findButton(renderer, translate('en', 'round.backlogContinue'));
  expect(continueBtn).toBeTruthy();

  await act(async () => { continueBtn!.props.onPress(); });
  expect(mockSetParams).toHaveBeenCalledWith({
    direction: 'de_to_th',
    mode: 'cards',
    waehlen: undefined,
    kapitel: undefined,
    bereich: undefined,
  });
  await act(async () => renderer.unmount());

  // Mit explizitem onContinueBacklog wird der Callback statt router.setParams gerufen.
  mockSetParams.mockClear();
  const onContinueBacklog = jest.fn();
  jest.mocked(buildTodayRound).mockResolvedValueOnce(round);
  await act(async () => {
    renderer = create(
      <TodayRoundRunner direction="de_to_th" onExit={jest.fn()} onContinueBacklog={onContinueBacklog} />
    );
  });
  await act(async () => { findButton(renderer, translate('en', 'card.reveal'))!.props.onPress(); });
  await act(async () => { await findRatingButton(renderer, 'rating.good')!.props.onPress(); });
  await act(async () => { findButton(renderer, translate('en', 'round.backlogContinue'))!.props.onPress(); });
  expect(onContinueBacklog).toHaveBeenCalledTimes(1);
  expect(mockSetParams).not.toHaveBeenCalled();
  await act(async () => renderer.unmount());
});

it('omits round.summaryResult when no graded tasks were answered', async () => {
  jest.mocked(buildTodayRound).mockResolvedValueOnce({
    plan: [{ kind: 'cards', items: 1 }],
    due: [makeItem(0)],
  });
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<TodayRoundRunner direction="de_to_th" onExit={jest.fn()} />);
  });
  const skipBtn = renderer.root.findAll(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      n.props.accessibilityLabel === translate('en', 'round.skipA11y') &&
      typeof n.props.onPress === 'function'
  )[0];
  await act(async () => { skipBtn!.props.onPress(); });

  const endText = JSON.stringify(renderer.toJSON());
  expect(endText).toContain(translate('en', 'round.done'));
  expect(endText).not.toContain('of 0 tasks felt solid');
  expect(endText).not.toContain('0 of');
  await act(async () => renderer.unmount());
});

it('counts answered listening drill questions in round.summaryResult', async () => {
  jest.mocked(buildTodayRound).mockResolvedValueOnce({
    plan: [{ kind: 'hoeren', items: 1 }],
    due: [],
  });
  jest.mocked(buildDrillSession).mockResolvedValueOnce({
    drill: 'tone',
    available: 1,
    questions: [
      {
        id: 'q1',
        drill: 'tone',
        direction: 'de_to_th',
        vocabId: activeVocabularyFor('th')[0].id,
        visible: null,
        visibleHint: null,
        speak: null,
        options: [{ label: 'low' }, { label: 'high' }],
        correctIndex: 1,
        explanation: 'Tone: high',
        solution: 'high',
      },
    ],
  });
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<TodayRoundRunner direction="de_to_th" onExit={jest.fn()} />);
  });
  const wrongOption = renderer.root.findAll(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      n.props.accessibilityState?.selected === false &&
      typeof n.props.onPress === 'function'
  )[0];
  await act(async () => { wrongOption!.props.onPress(); });
  await act(async () => { findButton(renderer, translate('en', 'common.next'))!.props.onPress(); });

  expect(JSON.stringify(renderer.toJSON())).toContain(
    translate('en', 'round.summaryResult', { correct: 0, total: 1 })
  );
  await act(async () => renderer.unmount());
});

it('shows LanguagePalette toggle, inserts accents, and renders diff + message in French DiktatSegment', async () => {
  jest.mocked(buildTodayRound).mockResolvedValueOnce({
    plan: [{ kind: 'diktat', items: 1 }],
    due: [],
  });
  jest.mocked(dictationTasksFor).mockReturnValueOnce([
    {
      id: 'd-fr-1',
      vocabId: 'fr-ou',
      language: 'fr',
      direction: 'de_to_fr',
      text: 'Où est la gare ?',
      german: 'Wo ist der Bahnhof?',
      meaning: 'Wo ist der Bahnhof?',
      roman: '',
      focus: 'ou',
    },
  ]);

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<TodayRoundRunner direction="de_to_fr" onExit={jest.fn()} />);
  });

  const paletteToggleLabel = `${translate('en', 'writing.paletteToggle')} · +`;
  const paletteToggle = findButton(renderer, paletteToggleLabel);
  expect(paletteToggle).toBeTruthy();

  await act(async () => {
    paletteToggle!.props.onPress();
  });

  const insertButton = renderer.root.findAll(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      typeof n.props.onPress === 'function' &&
      typeof n.props.accessibilityLabel === 'string' &&
      n.findAllByType(Text).some((t) => t.props.children === 'é')
  )[0];
  expect(insertButton).toBeTruthy();
  await act(async () => {
    insertButton!.props.onPress();
  });
  expect(renderer.root.findByType(TextInput).props.value).toBe('é');

  await act(async () => {
    renderer.root.findByType(TextInput).props.onChangeText('Ou est la cafe');
  });
  await act(async () => {
    findButton(renderer, translate('en', 'dictation.check'))!.props.onPress();
  });

  const json = JSON.stringify(renderer.toJSON());
  expect(json).toContain('Où est la gare ?');
  expect(json).toContain('Wo ist der Bahnhof?');
  const coloredTokens = renderer.root.findAllByType(Text).filter((node) => {
    const style = node.props.style;
    return style && !Array.isArray(style) && typeof style.color === 'string' && typeof node.props.children === 'string';
  });
  expect(coloredTokens.length).toBeGreaterThan(0);
  await act(async () => renderer.unmount());
});
