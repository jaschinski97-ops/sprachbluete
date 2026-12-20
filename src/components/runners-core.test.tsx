import type { ReactNode } from 'react';
import { Platform, Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { DictationRunner } from './dictation-runner';
import { ProductionRunner } from './production-runner';
import { ThemedButton } from './themed-button';
import { TodayRoundRunner } from './today-round-runner';
import { WordListRunner } from './word-list-runner';
import { WritingRunner } from './writing-runner';
import { dictionaries, type TranslationKey } from '@/lib/i18n';
import type { ProduktionsAufgabe } from '@/lib/production/tasks';
import type { DictationTask } from '@/lib/dictation/tasks';
import type { TodayRound } from '@/lib/today-round';
import type { WritingSession } from '@/lib/writing';
import type { WordList } from '@/lib/word-list';

const d = (key: TranslationKey) => dictionaries.de[key]!;

const mockStopPronunciation = jest.fn(async () => {});
const mockPlayPronunciation = jest.fn(async () => ({ kind: 'asset' as const, label: 'clip', toneStatus: 'passed' as const }));
const mockHasClip = jest.fn(async () => true);
const mockIsLanguageAvailable = jest.fn(async () => true);
const mockResolveClipUri = jest.fn<Promise<string | null>, [unknown]>(async () => 'file:///slow.wav');

const mockSlowPlayer = {
  shouldCorrectPitch: false,
  playbackRate: 1,
  setPlaybackRate: jest.fn(),
  addListener: jest.fn(),
  play: jest.fn(),
  remove: jest.fn(),
};
const mockCreateAudioPlayer = jest.fn(() => mockSlowPlayer);

const mockProduktionsAufgaben = jest.fn<Promise<ProduktionsAufgabe[]>, [unknown]>();
const mockErkennen = jest.fn<Promise<string | null>, [any]>();
const mockLoadOrCreateCardState = jest.fn(async (vocabId: string) => ({ vocabId }));
const mockRateCard = jest.fn(async () => ({}));
const mockRecordDrill = jest.fn(async () => {});
const mockRecordWordPractice = jest.fn(async () => {});
const mockLoadPracticeContext = jest.fn(async () => ({ cards: new Map(), practice: new Map(), now: 1 }));
const mockBuildDictationSession = jest.fn<DictationTask[], [unknown]>();
const mockDictationTasksFor = jest.fn<DictationTask[], [unknown, unknown]>();
const mockBuildWritingSession = jest.fn<Promise<WritingSession>, [unknown]>();
const mockSubmitWriting = jest.fn();
const mockBuildWordList = jest.fn<Promise<WordList>, [unknown]>();
const mockBuildTodayRound = jest.fn<Promise<TodayRound>, [unknown, unknown?, unknown?, unknown?]>();
const mockBuildDrillSession = jest.fn<Promise<{ available: number; drill: string; questions: any[] }>, [unknown]>();
const mockSatzaufgabenFuer = jest.fn<any[], [unknown, unknown]>(() => []);

jest.mock('@/lib/i18n', () => {
  const actual = jest.requireActual('@/lib/i18n') as typeof import('@/lib/i18n');
  return {
    ...actual,
    useLocale: () => ({
      ...actual.useLocale(),
      uiLanguage: 'de',
      t: (key: import('@/lib/i18n').TranslationKey, params?: import('@/lib/i18n/types').TParams) =>
        actual.translate('de', key, params),
      languageName: (code: import('@/lib/i18n').UiLanguage) => actual.languageDisplayName(code, 'de'),
    }),
  };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    text: '#111111',
    textSecondary: '#555555',
    accent: '#006666',
    borderSubtle: '#cccccc',
    cardBorder: '#dddddd',
    backgroundElement: '#ffffff',
    backgroundSelected: '#eeeeee',
    glass: '#ffffff',
    gradientStart: '#008866',
    gradientEnd: '#00aa88',
    gradientText: '#ffffff',
    success: '#008800',
    error: '#cc0000',
    rateAgainBg: '#ffdddd',
    rateAgainText: '#990000',
    rateHardBg: '#ffeecc',
    rateHardText: '#885500',
    rateGoodBg: '#ddffdd',
    rateGoodText: '#006600',
    rateEasyBg: '#ddeeff',
    rateEasyText: '#004488',
  }),
  useToneColor: () => (tone: string) => (tone === 'mid' ? '#008800' : '#cc0000'),
}));

jest.mock('./themed-view', () => {
  const React = jest.requireActual('react') as typeof import('react');
  const { View } = jest.requireActual('react-native') as typeof import('react-native');
  return { ThemedView: ({ children, ...props }: { children?: ReactNode }) => React.createElement(View, props, children) };
});

jest.mock('./themed-text', () => {
  const React = jest.requireActual('react') as typeof import('react');
  const { Text: RNText } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    ThemedText: ({ children, ...props }: { children?: ReactNode }) => React.createElement(RNText, props, children),
    displayLineHeight: (fontSize: number) => fontSize * 1.5,
  };
});

jest.mock('./themed-button', () => {
  const React = jest.requireActual('react') as typeof import('react');
  const { Pressable: RNPressable, Text: RNText } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    ThemedButton: ({ label, disabled, onPress, ...props }: { label: string; disabled?: boolean; onPress?: () => void }) =>
      React.createElement(
        RNPressable,
        { accessibilityRole: 'button', accessibilityLabel: label, disabled, onPress, ...props },
        React.createElement(RNText, null, label)
      ),
  };
});

jest.mock('./character-palette', () => ({ LanguagePalette: () => null }));
jest.mock('./flashcard', () => {
  const React = jest.requireActual('react') as typeof import('react');
  const { Text: RNText } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    Flashcard: ({ entry, revealed }: { entry: { term: string }; revealed: boolean }) =>
      React.createElement(RNText, null, `${entry.term}:${revealed ? 'open' : 'closed'}`),
  };
});
jest.mock('./aufnahme-vergleich', () => ({ AufnahmeVergleich: () => null }));

jest.mock('@/hooks/use-microphone-capture', () => ({
  useMicrophoneCapture: () => ({
    status: 'idle',
    isRecording: false,
    elapsedMs: 0,
    lastCapture: null,
    error: null,
    start: jest.fn(async () => true),
    stop: jest.fn(async () => null),
    cancel: jest.fn(),
    clear: jest.fn(),
  }),
}));

jest.mock('expo-audio', () => ({
  createAudioPlayer: () => mockCreateAudioPlayer(),
}));

jest.mock('@/lib/audio', () => ({
  hasPronunciationClip: () => mockHasClip(),
  isLanguageAvailable: () => mockIsLanguageAvailable(),
  playPronunciationWithStatus: () => mockPlayPronunciation(),
  stopPronunciation: () => mockStopPronunciation(),
  registerExternalPlaybackStopper: jest.fn(),
  stopBuiltInPlayback: jest.fn(async () => {}),
}));

jest.mock('@/lib/clips/lookup', () => ({
  resolveClipUri: (req: unknown) => mockResolveClipUri(req),
}));

jest.mock('@/lib/speaking/recognition', () => {
  const actual = jest.requireActual('@/lib/speaking/recognition') as typeof import('@/lib/speaking/recognition');
  return {
    ...actual,
    spracherkennung: () => ({
      verfuegbar: true,
      art: 'geraet',
      erkennen: (opts: any) => mockErkennen(opts),
    }),
  };
});

jest.mock('@/lib/production/tasks', () => ({
  produktionsAufgaben: (opts: unknown) => mockProduktionsAufgaben(opts),
}));

jest.mock('@/lib/repository', () => ({
  loadOrCreateCardState: (vocabId: string) => mockLoadOrCreateCardState(vocabId),
  rateCard: (...args: unknown[]) => (mockRateCard as any)(...args),
}));

jest.mock('@/lib/review-log', () => ({
  recordDrill: (...args: unknown[]) => (mockRecordDrill as any)(...args),
}));

jest.mock('@/lib/word-practice', () => ({
  loadPracticeContext: () => mockLoadPracticeContext(),
  recordWordPractice: (...args: unknown[]) => (mockRecordWordPractice as any)(...args),
}));

jest.mock('@/lib/dictation/tasks', () => ({
  buildDictationSession: (lang: unknown) => mockBuildDictationSession(lang),
  dictationTasksFor: (lang: unknown, dir: unknown) => mockDictationTasksFor(lang, dir),
  dictationFootnote: () => 'footnote',
}));

jest.mock('@/lib/writing', () => {
  const actual = jest.requireActual('@/lib/writing') as typeof import('@/lib/writing');
  return {
    ...actual,
    buildWritingSession: (opts: unknown) => mockBuildWritingSession(opts),
    submitWriting: (...args: unknown[]) => mockSubmitWriting(...args),
  };
});

jest.mock('@/lib/word-list', () => {
  const actual = jest.requireActual('@/lib/word-list') as typeof import('@/lib/word-list');
  return {
    ...actual,
    buildWordList: (opts: unknown) => mockBuildWordList(opts),
  };
});

jest.mock('@/lib/today-round', () => ({
  buildTodayRound: (...args: unknown[]) => (mockBuildTodayRound as any)(...args),
}));

jest.mock('@/lib/drills/session', () => ({
  buildDrillSession: (opts: unknown) => mockBuildDrillSession(opts),
}));

jest.mock('@/data/sentence-tasks', () => {
  const actual = jest.requireActual('@/data/sentence-tasks') as typeof import('@/data/sentence-tasks');
  return {
    ...actual,
    satzaufgabenFuer: (lang: unknown, anchor: unknown) => mockSatzaufgabenFuer(lang, anchor),
  };
});

let tree: ReactTestRenderer | undefined;

function findButton(label: string) {
  return tree!.root.findAll(
    (node) => node.props?.accessibilityLabel === label && typeof node.props?.onPress === 'function'
  )[0];
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  jest.resetAllMocks();
  mockStopPronunciation.mockResolvedValue(undefined);
  mockPlayPronunciation.mockResolvedValue({ kind: 'asset', label: 'clip', toneStatus: 'passed' });
  mockHasClip.mockResolvedValue(true);
  mockIsLanguageAvailable.mockResolvedValue(true);
  mockResolveClipUri.mockResolvedValue('file:///slow.wav');
  mockCreateAudioPlayer.mockReturnValue(mockSlowPlayer);
  mockLoadOrCreateCardState.mockImplementation(async (vocabId: string) => ({ vocabId }));
  mockRateCard.mockResolvedValue({});
  mockRecordDrill.mockResolvedValue(undefined);
  mockRecordWordPractice.mockResolvedValue(undefined);
  mockLoadPracticeContext.mockResolvedValue({ cards: new Map(), practice: new Map(), now: 1 });
  mockSatzaufgabenFuer.mockReturnValue([]);
});

afterEach(async () => {
  if (tree) {
    await act(async () => {
      tree!.unmount();
    });
    tree = undefined;
  }
});

describe('ProductionRunner (S-3)', () => {
  const tasks: ProduktionsAufgabe[] = [
    { id: 'p1', vocabId: 'v1', art: 'wort', bedeutung: 'Hallo', ziel: 'hello' },
    { id: 'p2', vocabId: 'v2', art: 'wort', bedeutung: 'Danke', ziel: 'thanks' },
  ];

  test('guards double-submit on check and self-rating and ignores late speech result', async () => {
    const rec = deferred<string | null>();
    mockProduktionsAufgaben.mockResolvedValue(tasks);
    mockErkennen.mockImplementationOnce(() => rec.promise);

    await act(async () => {
      tree = create(<ProductionRunner direction="de_to_en" onExit={() => {}} />);
    });

    const speakBtn = findButton(d('production.speakA11y'))!;
    await act(async () => {
      speakBtn.props.onPress();
    });
    // Button is disabled while listening.
    expect(findButton(d('production.listening'))!.props.disabled).toBe(true);

    // Open self-rate while speech recognition is still pending.
    await act(async () => {
      findButton(d('production.selfRate'))!.props.onPress();
    });
    // Late speech result must be ignored (no overwrite / no rating).
    await act(async () => {
      rec.resolve('hello');
    });
    expect(mockRateCard).not.toHaveBeenCalled();

    // Rapid double-tap on self-rating button rates only once and advances only once (to p2, not done).
    const goodBtn = findButton(d('rating.a11y').replace('{{label}}', d('rating.good')))!;
    await act(async () => {
      goodBtn.props.onPress();
      goodBtn.props.onPress();
    });
    expect(mockRateCard).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(tree!.toJSON())).toContain('Danke');
  });

  test('discards stale load results when direction changes', async () => {
    const first = deferred<ProduktionsAufgabe[]>();
    const second = deferred<ProduktionsAufgabe[]>();
    mockProduktionsAufgaben.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);

    await act(async () => {
      tree = create(<ProductionRunner direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      tree!.update(<ProductionRunner direction="de_to_es" onExit={() => {}} />);
    });
    await act(async () => {
      second.resolve([{ id: 'es1', vocabId: 'ves1', art: 'wort', bedeutung: 'Wasser', ziel: 'agua' }]);
    });
    await act(async () => {
      first.resolve([{ id: 'en1', vocabId: 'ven1', art: 'wort', bedeutung: 'ALT', ziel: 'old' }]);
    });

    const json = JSON.stringify(tree!.toJSON());
    expect(json).toContain('Wasser');
    expect(json).not.toContain('ALT');
  });

  test('guards double-submit on check button for exact answer', async () => {
    mockProduktionsAufgaben.mockResolvedValueOnce(tasks);
    await act(async () => {
      tree = create(<ProductionRunner direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      tree!.root.findByType(TextInput).props.onChangeText('hello');
    });
    const checkBtn = findButton(d('dictation.check'))!;
    await act(async () => {
      checkBtn.props.onPress();
      checkBtn.props.onPress();
    });
    expect(mockRateCard).toHaveBeenCalledTimes(1);
    expect(mockRecordDrill).toHaveBeenCalledTimes(1);
  });

  test('shows palette toggle for fr, diff on wrong answer, and iOS offline explanation for missing language', async () => {
    const originalOs = Platform.OS;
    Platform.OS = 'ios';
    mockProduktionsAufgaben.mockResolvedValueOnce([
      { id: 'pf1', vocabId: 'vf1', art: 'wort', bedeutung: 'wo', ziel: 'où' },
    ]);
    mockErkennen.mockImplementationOnce(async ({ onFehler }: { onFehler?: (f: string) => void }) => {
      onFehler?.('sprache-fehlt');
      return null;
    });
    try {
      await act(async () => {
        tree = create(<ProductionRunner direction="de_to_fr" onExit={() => {}} />);
      });
      expect(findButton(`${d('writing.paletteToggle')} · +`)).toBeTruthy();
      await act(async () => {
        findButton(d('production.speakA11y'))!.props.onPress();
      });
      expect(JSON.stringify(tree!.toJSON())).toContain(
        d('recognition.iosOfflineExplain').replace('{{language}}', 'Französisch')
      );
      await act(async () => {
        tree!.root.findByType(TextInput).props.onChangeText('ici');
      });
      await act(async () => {
        findButton(d('dictation.check'))!.props.onPress();
      });
      const json = JSON.stringify(tree!.toJSON());
      expect(json).toContain(d('roleplay.answer'));
      expect(json).toContain('ici');
      expect(json).toContain('où');
      // Keine doppelte subtitle-Musterlösung neben ProductionDiff.
      const subtitleTargets = tree!.root.findAll(
        (node) => node.props?.type === 'subtitle' && node.props?.children === 'où'
      );
      expect(subtitleTargets).toHaveLength(0);
      // Selbstbewertung als farbige Pills (backgroundColor gesetzt).
      const goodBtn = findButton(d('rating.a11y').replace('{{label}}', d('rating.good')))!;
      expect(JSON.stringify(goodBtn.findAll(() => true).map((n) => n.props?.style))).toContain('#ddffdd');
    } finally {
      Platform.OS = originalOs;
    }
  });

  test('does not duplicate target as subtitle on accent hint in ProductionRunner', async () => {
    mockProduktionsAufgaben.mockResolvedValueOnce([
      { id: 'pf2', vocabId: 'vf2', art: 'satz', bedeutung: 'Danke für den Kaffee', ziel: 'Merci pour le café' },
    ]);
    await act(async () => {
      tree = create(<ProductionRunner direction="de_to_fr" onExit={() => {}} />);
    });
    await act(async () => {
      tree!.root.findByType(TextInput).props.onChangeText('Merci pour le cafe');
    });
    await act(async () => {
      findButton(d('dictation.check'))!.props.onPress();
    });
    const subtitleTargets = tree!.root.findAll(
      (node) => node.props?.type === 'subtitle' && node.props?.children === 'Merci pour le café'
    );
    expect(subtitleTargets).toHaveLength(0);
    expect(JSON.stringify(tree!.toJSON())).toContain('Merci pour le café');
  });
});

describe('DictationRunner (S-4 & L-4)', () => {
  const sampleTasks: DictationTask[] = [
    {
      id: 'dictation-v1',
      vocabId: 'v1',
      language: 'en',
      direction: 'de_to_en',
      text: 'Hello world.',
      german: 'Hallo Welt.',
      meaning: 'Hallo Welt.',
      roman: '',
      focus: 'greeting',
    },
    {
      id: 'dictation-v2',
      vocabId: 'v2',
      language: 'en',
      direction: 'de_to_en',
      text: 'Good morning.',
      german: 'Guten Morgen.',
      meaning: 'Guten Morgen.',
      roman: '',
      focus: 'greeting',
    },
  ];

  test('prevents duplicate submit in same tick and renders spaced Latin diff cleanly', async () => {
    const cardGate = deferred<void>();
    mockBuildDictationSession.mockReturnValue(sampleTasks);
    mockRateCard.mockImplementationOnce(async () => {
      await cardGate.promise;
      return {};
    });

    await act(async () => {
      tree = create(<DictationRunner language="en" direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      tree!.root.findByType(TextInput).props.onChangeText('Hello earth.');
    });
    const checkBtn = findButton(d('dictation.checkA11y'))!;
    await act(async () => {
      checkBtn.props.onPress();
      checkBtn.props.onPress();
    });
    await act(async () => {
      cardGate.resolve();
    });

    expect(mockRecordDrill).toHaveBeenCalledTimes(1);
    expect(mockRecordWordPractice).toHaveBeenCalledTimes(1);

    // Verify DiffLine text matches scoring.ts spacing without double spaces or space before closing punctuation.
    const joinedTexts = tree!.root
      .findAllByType(Text)
      .map((node) => (Array.isArray(node.props.children) ? node.props.children.map((c: any) => c?.props?.children ?? c).join('') : ''))
      .filter(Boolean);
    expect(joinedTexts).toContain('Hello world.');
  });

  test('cancels pending playSlow on unmount and stops slow player when play() starts', async () => {
    const uriGate = deferred<string | null>();
    mockBuildDictationSession.mockReturnValue(sampleTasks);
    mockResolveClipUri.mockImplementationOnce(() => uriGate.promise);

    await act(async () => {
      tree = create(<DictationRunner language="en" direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      findButton(d('dictation.playSlowA11y'))!.props.onPress();
    });
    await act(async () => {
      tree!.unmount();
      tree = undefined;
    });
    await act(async () => {
      uriGate.resolve('file:///late.wav');
    });
    expect(mockCreateAudioPlayer).not.toHaveBeenCalled();

    // Also test mutual stop between playSlow() and play().
    mockResolveClipUri.mockResolvedValueOnce('file:///slow.wav');
    await act(async () => {
      tree = create(<DictationRunner language="en" direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      await findButton(d('dictation.playSlowA11y'))!.props.onPress();
    });
    expect(mockCreateAudioPlayer).toHaveBeenCalledTimes(1);
    await act(async () => {
      await findButton(d('dictation.play'))!.props.onPress();
    });
    expect(mockSlowPlayer.remove).toHaveBeenCalled();
  });

  test('hides task.roman when language is Latin or roman equals text', async () => {
    mockBuildDictationSession.mockReturnValue([
      {
        id: 'd-latin',
        vocabId: 'vl1',
        language: 'en',
        direction: 'de_to_en',
        text: 'Hello world.',
        german: 'Hallo Welt.',
        meaning: 'Hallo Welt.',
        roman: 'legacy-latin-roman',
        focus: 'greeting',
      },
    ]);
    await act(async () => {
      tree = create(<DictationRunner language="en" direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      tree!.root.findByType(TextInput).props.onChangeText('Hello world.');
    });
    await act(async () => {
      findButton(d('dictation.checkA11y'))!.props.onPress();
    });
    expect(JSON.stringify(tree!.toJSON())).not.toContain('legacy-latin-roman');
  });
});

describe('WritingRunner (S-4 & S-15)', () => {
  test('shows error state when buildWritingSession rejects', async () => {
    mockBuildWritingSession.mockRejectedValueOnce(new Error('DB kaputt'));
    await act(async () => {
      tree = create(<WritingRunner direction="de_to_en" onExit={() => {}} />);
    });
    expect(JSON.stringify(tree!.toJSON())).toContain('DB kaputt');
  });

  test('guards duplicate submit with ref and uses theme.borderSubtle', async () => {
    const submitGate = deferred<any>();
    mockBuildWritingSession.mockResolvedValueOnce({
      direction: 'de_to_en',
      prompts: [
        {
          id: 'w1',
          vocabId: 'v1',
          direction: 'de_to_en',
          language: 'en',
          shown: 'Hallo',
          solution: 'hello',
          targets: ['hello'],
          extras: [],
        },
      ],
    } as unknown as WritingSession);
    mockSubmitWriting.mockImplementationOnce(() => submitGate.promise);

    await act(async () => {
      tree = create(<WritingRunner direction="de_to_en" onExit={() => {}} />);
    });
    const input = tree!.root.findByType(TextInput);
    const flatStyle = Object.assign({}, ...(Array.isArray(input.props.style) ? input.props.style : [input.props.style]));
    expect(flatStyle.borderColor).toBe('#cccccc');

    const checkBtn = findButton(d('writing.checkA11y'))!;
    await act(async () => {
      checkBtn.props.onPress();
      checkBtn.props.onPress();
    });
    await act(async () => {
      submitGate.resolve({
        prompt: { id: 'w1', vocabId: 'v1', solution: 'hello', extras: [] },
        given: 'hello',
        assisted: false,
        rating: 3,
        verdict: { correct: true, exact: true },
      });
    });
    expect(mockSubmitWriting).toHaveBeenCalledTimes(1);
  });

  test('hides accent hint for fr/pt/it without accent chars and uses semantic feedback border colors', async () => {
    mockBuildWritingSession.mockResolvedValueOnce({
      direction: 'de_to_fr',
      prompts: [
        {
          id: 'wf1',
          vocabId: 'vf1',
          direction: 'de_to_fr',
          language: 'fr',
          shown: 'Hallo',
          solution: 'bonjour',
          targets: ['bonjour'],
          extras: [],
        },
        {
          id: 'wf2',
          vocabId: 'vf2',
          direction: 'de_to_fr',
          language: 'fr',
          shown: 'wo',
          solution: 'où',
          targets: ['où'],
          extras: [],
        },
      ],
    } as unknown as WritingSession);
    mockSubmitWriting.mockResolvedValueOnce({
      prompt: { id: 'wf1', vocabId: 'vf1', solution: 'bonjour', extras: [] },
      given: 'bonjr',
      assisted: false,
      rating: 1,
      verdict: { correct: false, exact: false, typo: false, mistake: 'different', message: { key: 'writing.mistakeDifferent' }, matched: 'bonjour', distance: 2 },
    });

    await act(async () => {
      tree = create(<WritingRunner direction="de_to_fr" onExit={() => {}} />);
    });
    expect(JSON.stringify(tree!.toJSON())).toContain(
      d('writing.promptGeneric').replace('{{language}}', 'Französisch')
    );
    await act(async () => {
      findButton(d('writing.checkA11y'))!.props.onPress();
    });
    const feedbackBoxes = tree!.root.findAll((node) => {
      const style = Array.isArray(node.props?.style)
        ? Object.assign({}, ...node.props.style.filter(Boolean))
        : node.props?.style;
      return style?.borderWidth === 2 && style?.borderColor === '#cc0000';
    });
    expect(feedbackBoxes.length).toBeGreaterThanOrEqual(1);
    await act(async () => {
      findButton(d('common.next'))!.props.onPress();
    });
    expect(JSON.stringify(tree!.toJSON())).toContain(d('writing.promptFr'));
  });
});

describe('WordListRunner (S-15)', () => {
  test('shows error state and retries when buildWordList rejects', async () => {
    mockBuildWordList
      .mockRejectedValueOnce(new Error('Wortliste fehlgeschlagen'))
      .mockResolvedValueOnce({ direction: 'de_to_en', items: [], available: 0 });

    await act(async () => {
      tree = create(<WordListRunner direction="de_to_en" onExit={() => {}} />);
    });
    expect(JSON.stringify(tree!.toJSON())).toContain('Wortliste fehlgeschlagen');

    await act(async () => {
      findButton(d('common.retry'))!.props.onPress();
    });
    expect(mockBuildWordList).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(tree!.toJSON())).toContain(d('writing.noneForDirection'));
  });

  test('shows verdict message, correct article, and semantic border colors in word mode', async () => {
    mockBuildWordList.mockResolvedValueOnce({
      direction: 'en_to_de',
      available: 1,
      items: [
        {
          vocabId: 'de-haus',
          direction: 'en_to_de',
          word: 'das Haus',
          roman: null,
          meaning: 'house',
          writing: {
            id: 'w-de-haus',
            vocabId: 'de-haus',
            direction: 'en_to_de',
            language: 'de',
            shown: 'house',
            shownHint: null,
            solution: 'das Haus',
            targets: ['das Haus'],
            extras: [],
          },
        },
      ],
    });
    await act(async () => {
      tree = create(<WordListRunner direction="en_to_de" onExit={() => {}} />);
    });
    await act(async () => {
      findButton(d('wordList.modeWord'))!.props.onPress();
    });
    await act(async () => {
      findButton(d('wordList.start'))!.props.onPress();
    });
    await act(async () => {
      tree!.root.findByType(TextInput).props.onChangeText('der Haus');
    });
    await act(async () => {
      findButton(d('wordList.check'))!.props.onPress();
    });
    const json = JSON.stringify(tree!.toJSON());
    expect(json).toContain(d('writing.mistakeArticleWrong'));
    expect(json).toContain(d('writing.correctArticle').replace('{{article}}', 'das'));
    const errorRows = tree!.root.findAll((node) => {
      const style = Array.isArray(node.props?.style)
        ? Object.assign({}, ...node.props.style.filter(Boolean))
        : node.props?.style;
      return style?.borderWidth === 1 && style?.borderColor === '#cc0000';
    });
    expect(errorRows.length).toBeGreaterThanOrEqual(1);
  });
});

describe('TodayRoundRunner (S-5 & S-17)', () => {
  test('shows assembling instead of emptySkip while HoerenSegment loads and ignores stale restart', async () => {
    const firstRound = deferred<TodayRound>();
    const drillGate = deferred<{ available: number; drill: string; questions: any[] }>();
    mockBuildTodayRound
      .mockImplementationOnce(() => firstRound.promise)
      .mockResolvedValueOnce({
        plan: [{ kind: 'hoeren', items: 1 }],
        due: [],
        counts: { due: 0, new: 0 },
      } as unknown as TodayRound);
    mockBuildDrillSession.mockImplementationOnce(() => drillGate.promise);

    await act(async () => {
      tree = create(<TodayRoundRunner direction="de_to_en" onExit={() => {}} />);
    });
    // First load fails, retry starts second load cleanly.
    await act(async () => {
      firstRound.reject(new Error('Load fail'));
    });
    expect(JSON.stringify(tree!.toJSON())).toContain('Load fail');
    await act(async () => {
      findButton(d('common.retry'))!.props.onPress();
    });

    const json = JSON.stringify(tree!.toJSON());
    expect(json).toContain(d('drill.assembling'));
    expect(json).not.toContain(d('round.emptySkip'));

    await act(async () => {
      drillGate.resolve({ available: 0, drill: 'listening', questions: [] });
    });
    expect(JSON.stringify(tree!.toJSON())).toContain(d('round.emptySkip'));
  });

  test('guards KartenSegment double-rate and stops Hoeren playback on unmount', async () => {
    const rateGate = deferred<void>();
    mockRateCard.mockImplementationOnce(async () => {
      await rateGate.promise;
      return {};
    });
    mockBuildTodayRound.mockResolvedValueOnce({
      plan: [{ kind: 'cards', items: 2 }],
      due: [
        { entry: { id: 'v1', term: 'one', language: 'en' }, card: { vocabId: 'v1' }, bridgeEntry: undefined },
        { entry: { id: 'v2', term: 'two', language: 'en' }, card: { vocabId: 'v2' }, bridgeEntry: undefined },
      ],
      counts: { due: 2, new: 0 },
    } as unknown as TodayRound);

    await act(async () => {
      tree = create(<TodayRoundRunner direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      findButton(d('card.reveal'))!.props.onPress();
    });
    const goodBtn = findButton(d('rating.a11y').replace('{{label}}', d('rating.good')))!;
    await act(async () => {
      goodBtn.props.onPress();
      goodBtn.props.onPress();
    });
    await act(async () => {
      rateGate.resolve();
    });
    expect(mockRateCard).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(tree!.toJSON())).toContain('two:closed');
  });

  test('DiktatSegment disables check while busy, prevents double submit, and shows meaning on non-de direction', async () => {
    const rateGate = deferred<void>();
    mockDictationTasksFor.mockReturnValue([
      {
        id: 'd1',
        vocabId: 'v1',
        language: 'th',
        direction: 'en_to_th',
        text: 'สวัสดี',
        german: 'Hallo auf Deutsch',
        meaning: 'Hello in English',
        roman: 'sa-wat-dee',
        focus: 'greeting',
      },
    ]);
    mockBuildTodayRound.mockResolvedValueOnce({
      plan: [{ kind: 'diktat', items: 1 }],
      due: [],
      counts: { due: 0, new: 0 },
    } as unknown as TodayRound);
    mockRateCard.mockImplementationOnce(async () => {
      await rateGate.promise;
      return {};
    });

    await act(async () => {
      tree = create(<TodayRoundRunner direction="en_to_th" onExit={() => {}} />);
    });
    await act(async () => {
      tree!.root.findByType(TextInput).props.onChangeText('สวัสดี');
    });
    const checkBtn = tree!.root.findAllByType(ThemedButton).find((n) => n.props.label === d('dictation.check'))!;
    expect(checkBtn.props.disabled).toBe(false);
    await act(async () => {
      checkBtn.props.onPress();
      checkBtn.props.onPress();
    });
    await act(async () => {
      rateGate.resolve();
    });
    expect(mockRecordDrill).toHaveBeenCalledTimes(1);
    expect(mockRateCard).toHaveBeenCalledTimes(1);
    const json = JSON.stringify(tree!.toJSON());
    expect(json).toContain('Hello in English');
    expect(json).not.toContain('Hallo auf Deutsch');
  });

  test('ShadowingSegment discards late playback result on unmount', async () => {
    const clipGate = deferred<boolean>();
    mockSatzaufgabenFuer.mockReturnValue([
      { id: 's1', vocabId: 'v1', german: 'Hallo', meaning: 'Hallo', text: 'Hello', roman: '' },
    ]);
    mockBuildTodayRound.mockResolvedValueOnce({
      plan: [{ kind: 'shadowing', items: 1 }],
      due: [],
      counts: { due: 0, new: 0 },
    } as unknown as TodayRound);
    mockHasClip.mockImplementationOnce(() => clipGate.promise);

    await act(async () => {
      tree = create(<TodayRoundRunner direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      tree!.unmount();
      tree = undefined;
    });
    await act(async () => {
      clipGate.resolve(true);
    });
    expect(mockPlayPronunciation).not.toHaveBeenCalled();
    expect(mockStopPronunciation).toHaveBeenCalled();
  });

  test('HoerenSegment cancels pending auto-play on unmount', async () => {
    const clipGate = deferred<boolean>();
    mockBuildTodayRound.mockResolvedValueOnce({
      plan: [{ kind: 'hoeren', items: 1 }],
      due: [],
      counts: { due: 0, new: 0 },
    } as unknown as TodayRound);
    mockBuildDrillSession.mockResolvedValueOnce({
      available: 1,
      drill: 'listening',
      questions: [
        {
          id: 'q1',
          drill: 'listening',
          direction: 'de_to_en',
          vocabId: 'v1',
          visible: null,
          visibleHint: null,
          speak: { text: 'hello', language: 'en' },
          solution: 'Hallo',
          explanation: '',
          options: [{ label: 'Hallo' }, { label: 'Tschüss' }],
          correctIndex: 0,
        },
      ],
    });
    mockHasClip.mockImplementationOnce(() => clipGate.promise);

    await act(async () => {
      tree = create(<TodayRoundRunner direction="de_to_en" onExit={() => {}} />);
    });
    await act(async () => {
      tree!.unmount();
      tree = undefined;
    });
    await act(async () => {
      clipGate.resolve(true);
    });
    expect(mockPlayPronunciation).not.toHaveBeenCalled();
    expect(mockStopPronunciation).toHaveBeenCalled();
  });
});
