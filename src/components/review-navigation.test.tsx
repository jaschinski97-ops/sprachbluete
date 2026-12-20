import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import ReviewScreen from '@/app/review';
import { translate } from '@/lib/i18n';
import { loadChapterProgress } from '@/lib/chapter-flow';
import { buildReviewQueue } from '@/lib/review-session';
import { rateCard } from '@/lib/repository';
import { ThemedButton } from '@/components/themed-button';

let mockParams: Record<string, string | undefined> = {};
const mockSetParams = jest.fn((next: Record<string, string | undefined>) => {
  mockParams = { ...mockParams, ...next };
});

jest.mock('expo-audio', () => ({}));

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ setParams: mockSetParams }),
}));

jest.mock('@/lib/profile', () => ({
  loadProfile: async () => ({ language: 'de', review: null }),
  setReviewSpot: async () => ({ language: 'de', review: null }),
  setLanguage: async () => ({ language: 'de', review: null }),
}));

jest.mock('@/lib/chapter-flow', () => ({
  ...jest.requireActual('@/lib/chapter-flow'),
  chapterSteps: () => [['cards', 'mode.cards'], ['writing', 'mode.writing']],
  defaultStage: () => 'beginner',
  loadChapterProgress: jest.fn(),
  nextStepFor: () => null,
}));

jest.mock('@/lib/learning-path', () => ({
  finishChapter: async () => undefined,
  markStepPractised: async () => [],
  pickedStage: async () => 'beginner',
  pickStage: async () => undefined,
}));

jest.mock('@/lib/review-session', () => ({
  directionLabel: () => 'German',
  buildReviewQueue: jest.fn(),
}));

jest.mock('@/lib/repository', () => ({
  rateCard: jest.fn(),
  readMeta: async (_key: string, fallback: unknown) => fallback,
}));

jest.mock('@/components/flashcard', () => ({ Flashcard: () => null }));
jest.mock('@/components/writing-runner', () => ({
  WritingRunner: (props: { entries?: unknown[] }) => {
    const React = require('react');
    const { Text } = require('react-native');
    return React.createElement(Text, { testID: 'writing-entries' }, String(props.entries?.length ?? 'none'));
  },
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const sampleWord = {
  id: 'apple',
  language: 'de',
  term: 'Apfel',
  romanization: 'Apfel',
  german: 'Apfel',
  syllables: [],
  translations: { en: 'apple' },
};

const sampleChapter = {
  id: 'ch1',
  situation: {
    id: 'ch1',
    level: 'A1',
    topic: 'market',
    title: 'Market',
    setting: 'Street',
    turns: [],
    translations: { en: { title: 'Market', setting: 'Street', turns: [] } },
  },
  vocabulary: [sampleWord],
};

describe('ReviewScreen navigation & CardSession (S-1, S-2, S-13)', () => {
  beforeEach(() => {
    mockParams = {};
    mockSetParams.mockClear();
    jest.mocked(loadChapterProgress).mockReset().mockResolvedValue({
      chapters: [sampleChapter as never],
      finished: [],
      practised: {},
      checks: {},
    });
    jest.mocked(buildReviewQueue).mockReset().mockResolvedValue([
      { entry: sampleWord, card: { vocabId: 'apple' }, bridgeEntry: null } as never,
    ]);
    jest.mocked(rateCard).mockReset().mockResolvedValue({} as never);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('leert practiceChapter bei Deep-Link ohne ?kapitel=, direction-Wechsel und onExit (S-1)', async () => {
    mockParams = { direction: 'en_to_de', mode: 'cards', kapitel: 'ch1' };
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<ReviewScreen />);
    });
    // Nach Auflösung des Kapitel-Parameters ist `ch1` aktiv.
    await act(async () => {
      renderer.update(<ReviewScreen />);
    });
    expect(JSON.stringify(renderer.toJSON())).toContain('Market');

    // Deep-Link auf `writing` ohne `?kapitel=` darf `ch1`-Wörter nicht mitnehmen.
    mockParams = { direction: 'en_to_de', mode: 'writing', kapitel: undefined };
    await act(async () => {
      renderer.update(<ReviewScreen />);
    });
    const textAfterDeepLink = JSON.stringify(renderer.toJSON());
    expect(textAfterDeepLink).not.toContain('Market');
    expect(textAfterDeepLink).toContain('"none"');

    // Kapitel erneut laden und per Zurück (`onExit`) leeren.
    mockParams = { direction: 'en_to_de', mode: 'cards', kapitel: 'ch1' };
    await act(async () => {
      renderer.update(<ReviewScreen />);
    });
    await act(async () => {
      renderer.update(<ReviewScreen />);
    });
    expect(JSON.stringify(renderer.toJSON())).toContain('Market');
    const backBtn = renderer.root
      .findAllByType(ThemedButton)
      .find((node) => node.props.label === translate('en', 'common.back'))!;
    await act(async () => {
      backBtn.props.onPress();
    });
    await act(async () => {
      renderer.update(<ReviewScreen />);
    });
    expect(mockParams.mode).toBe('path');
    expect(mockParams.kapitel).toBeUndefined();
    // Nach `onExit` darf eine freie Übung ohne `?kapitel=` keine alten Kapitelwörter zeigen.
    mockParams = { direction: 'en_to_de', mode: 'writing', kapitel: undefined };
    await act(async () => {
      renderer.update(<ReviewScreen />);
    });
    expect(JSON.stringify(renderer.toJSON())).not.toContain('Market');
    expect(JSON.stringify(renderer.toJSON())).toContain('"none"');

    // Richtungswechsel startet `ReviewBody` sauber neu.
    mockParams = { direction: 'en_to_es', mode: 'writing', kapitel: undefined };
    await act(async () => {
      renderer.update(<ReviewScreen />);
    });
    expect(JSON.stringify(renderer.toJSON())).not.toContain('Market');
    expect(JSON.stringify(renderer.toJSON())).toContain('"none"');
    await act(async () => renderer.unmount());
  });

  it('ruft onChapterResolved im catch von loadChapterProgress auf und zeigt chapterError außerhalb path (S-2)', async () => {
    jest.mocked(loadChapterProgress).mockRejectedValueOnce(new Error('Chapter DB broken'));
    mockParams = { direction: 'en_to_de', mode: 'cards', kapitel: 'ch1' };
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<ReviewScreen />);
    });
    expect(mockSetParams).toHaveBeenCalledWith({ kapitel: undefined });
    await act(async () => {
      renderer.update(<ReviewScreen />);
    });
    expect(JSON.stringify(renderer.toJSON())).toContain('Chapter DB broken');
    await act(async () => renderer.unmount());
  });

  it('ignoriert veraltete buildReviewQueue-Antworten nach restart und räumt den 50-ms-Timer auf (S-13)', async () => {
    jest.useFakeTimers();
    const first = deferred<never[]>();
    const second = deferred<never[]>();
    jest.mocked(buildReviewQueue)
      .mockResolvedValueOnce([
        { entry: sampleWord, card: { vocabId: 'apple' }, bridgeEntry: null } as never,
      ])
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    mockParams = { direction: 'en_to_de', mode: 'cards' };

    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<ReviewScreen />);
    });

    // Erst fertig machen, damit `common.recheck` sichtbar ist.
    const reveal = renderer.root
      .findAllByType(ThemedButton)
      .find((node) => node.props.label === translate('en', 'card.reveal'))!;
    await act(async () => {
      reveal.props.onPress();
    });
    const good = renderer.root.findAll(
      (node) => node.props.accessibilityLabel === translate('en', 'rating.a11y', { label: translate('en', 'rating.good') })
    )[0];
    await act(async () => {
      await good.props.onPress();
    });
    expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'cards.done'));

    // Erster Restart (pending) → Unmount vor Abschluss und Timer-Test.
    const recheck = renderer.root
      .findAllByType(ThemedButton)
      .find((node) => node.props.label === translate('en', 'common.recheck'))!;
    await act(async () => {
      recheck.props.onPress();
    });
    // Zähler wurden zurückgesetzt, nichts Altes steht mehr da.
    expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'cards.assembling'));

    // Altes Promise löst nach Unmount auf → kein Crash/Warning.
    await act(async () => {
      renderer.unmount();
    });
    await act(async () => {
      first.resolve([]);
      second.resolve([]);
      jest.advanceTimersByTime(100);
    });
  });
});
