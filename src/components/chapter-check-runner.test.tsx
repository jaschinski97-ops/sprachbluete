import { TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ChapterCheckRunner } from './chapter-check-runner';
import { ThemedButton } from './themed-button';
import { stopPronunciation } from '@/lib/audio';
import type { CheckQuestion } from '@/lib/chapter-check';
import { translate } from '@/lib/i18n';
import type { LearningChapter } from '@/lib/learning-path';
import { resetReadingAidForTests, saveReadingAid } from '@/lib/reading-aid';
import { rateCard } from '@/lib/repository';
import { recordWordPractice } from '@/lib/word-practice';

let mockQuestions: CheckQuestion[] = [
  {
    id: 'q1',
    kind: 'word',
    prompt: 'hello',
    options: ['hallo', 'tschüss'],
    correctIndex: 0,
    vocabId: 'v1',
  },
  {
    id: 'q2',
    kind: 'sentence',
    prompt: 'good morning',
    options: ['guten morgen', 'gute nacht'],
    correctIndex: 0,
    vocabId: 'v2',
  },
];

jest.mock('@/lib/audio', () => ({
  playPronunciationWithStatus: jest.fn(async () => ({ kind: 'tts', label: 'audio.systemVoice' })),
  stopPronunciation: jest.fn(async () => {}),
}));
jest.mock('@/lib/word-practice', () => ({
  recordWordPractice: jest.fn(async () => {}),
}));
jest.mock('@/lib/repository', () => ({
  rateCard: jest.fn(async () => ({})),
}));
jest.mock('@/lib/chapter-check', () => {
  const actual = jest.requireActual('@/lib/chapter-check');
  return {
    ...actual,
    CHECK_PASS: 0.8,
    checkPassed: (correct: number, total: number) => total > 0 && correct / total >= 0.8,
    buildChapterCheck: () => mockQuestions,
  };
});

const chapter = { id: 'ch-1', title: 'Test', level: 'A1', situationIds: [], vocabIds: [] } as unknown as LearningChapter;

const button = (renderer: ReactTestRenderer, key: Parameters<typeof translate>[1]) =>
  renderer.root.findAllByType(ThemedButton).find((n) => n.props.label === translate('en', key));

const pressByText = (renderer: ReactTestRenderer, label: string) =>
  renderer.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function'
    && n.props.accessibilityLabel === label)[0];

beforeEach(() => {
  jest.clearAllMocks();
  resetReadingAidForTests();
  mockQuestions = [
    {
      id: 'q1',
      kind: 'word',
      prompt: 'hello',
      options: ['hallo', 'tschüss'],
      correctIndex: 0,
      vocabId: 'v1',
    },
    {
      id: 'q2',
      kind: 'sentence',
      prompt: 'good morning',
      options: ['guten morgen', 'gute nacht'],
      correctIndex: 0,
      vocabId: 'v2',
    },
  ];
});

it('guards double answers/next taps, stops audio on unmount, and retries failed save (S-6)', async () => {
  const onResult = jest.fn()
    .mockRejectedValueOnce(new Error('disk full'))
    .mockResolvedValueOnce({ chapterId: 'ch-1', stage: 0, lastCheckedAt: Date.now(), nextDueAt: Date.now() + 21 * 86_400_000 });

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ChapterCheckRunner
        chapter={chapter}
        direction="de_to_en"
        kind="first"
        record={null}
        onResult={onResult}
        onNextChapter={() => {}}
        onExit={() => {}}
      />
    );
  });

  await act(async () => { button(renderer, 'chapterCheck.start')!.props.onPress(); });

  const q1Option = renderer.root.findAll((n) => n.props.accessibilityLabel === 'hallo' && typeof n.props.onPress === 'function')[0];
  await act(async () => {
    q1Option.props.onPress();
    q1Option.props.onPress();
  });
  expect(recordWordPractice).toHaveBeenCalledTimes(1);
  expect(rateCard).not.toHaveBeenCalled();

  const nextBtn = button(renderer, 'common.next')!;
  await act(async () => {
    nextBtn.props.onPress();
    nextBtn.props.onPress();
  });
  // Question 2 should be active (not skipped past end).
  expect(JSON.stringify(renderer.toJSON())).toContain('good morning');

  const q2Option = renderer.root.findAll((n) => n.props.accessibilityLabel === 'guten morgen' && typeof n.props.onPress === 'function')[0];
  await act(async () => { q2Option.props.onPress(); });
  expect(rateCard).not.toHaveBeenCalled();
  await act(async () => { button(renderer, 'common.next')!.props.onPress(); });

  expect(onResult).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'chapterCheck.saveFailed'));
  const retryBtn = button(renderer, 'common.retry');
  expect(retryBtn).toBeTruthy();

  await act(async () => { retryBtn!.props.onPress(); });
  expect(onResult).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(renderer.toJSON())).not.toContain(translate('en', 'chapterCheck.saveFailed'));

  await act(async () => renderer.unmount());
  expect(stopPronunciation).toHaveBeenCalled();
});

it('disables retry button while failed recheck is still saving (saveGenRef)', async () => {
  let resolveSave!: (rec: null) => void;
  const onResult = jest.fn(() => new Promise<null>((r) => { resolveSave = r; }));

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ChapterCheckRunner
        chapter={chapter}
        direction="de_to_en"
        kind="recheck"
        record={null}
        onResult={onResult}
        onNextChapter={() => {}}
        onExit={() => {}}
      />
    );
  });

  await act(async () => { button(renderer, 'chapterCheck.start')!.props.onPress(); });
  // Answer both wrongly so `!passed`.
  const q1Wrong = renderer.root.findAll((n) => n.props.accessibilityLabel === 'tschüss' && typeof n.props.onPress === 'function')[0];
  await act(async () => { q1Wrong.props.onPress(); });
  await act(async () => { button(renderer, 'common.next')!.props.onPress(); });
  const q2Wrong = renderer.root.findAll((n) => n.props.accessibilityLabel === 'gute nacht' && typeof n.props.onPress === 'function')[0];
  await act(async () => { q2Wrong.props.onPress(); });
  await act(async () => { button(renderer, 'common.next')!.props.onPress(); });

  const treeText = JSON.stringify(renderer.toJSON());
  expect(treeText).toContain(translate('en', 'chapterCheck.recheckFocus'));
  expect(treeText).toContain(translate('en', 'chapterCheck.yourAnswer', { answer: 'tschüss' }));
  expect(treeText).toContain(translate('en', 'chapterCheck.yourAnswer', { answer: 'gute nacht' }));

  expect(onResult).toHaveBeenCalledTimes(1);
  expect(button(renderer, 'chapterCheck.retry')!.props.disabled).toBe(true);
  await act(async () => { resolveSave(null); });
  expect(button(renderer, 'chapterCheck.retry')!.props.disabled).toBe(false);
  await act(async () => renderer.unmount());
});

it('meldet nur Schreibfragen an FSRS (1 falsch / 3 richtig, nie 4) und zeigt Lösung + eigene Antwort', async () => {
  mockQuestions = [
    {
      id: 'w:v1',
      kind: 'word',
      vocabId: 'v1',
      prompt: 'ข้าว',
      roman: 'khao',
      options: ['Reis', 'Wasser'],
      correctIndex: 0,
    },
    {
      id: 't:v2',
      kind: 'write',
      vocabId: 'v2',
      prompt: 'Wasser',
      options: [],
      correctIndex: -1,
      solutionRoman: 'nam',
      writing: {
        id: 'writing:de_to_th:v2',
        vocabId: 'v2',
        direction: 'de_to_th',
        language: 'th',
        shown: 'Wasser',
        shownHint: null,
        targets: ['น้ำ'],
        solution: 'น้ำ · nam',
        extras: [],
      },
    },
    {
      id: 't:v3',
      kind: 'write',
      vocabId: 'v3',
      prompt: 'Tee',
      options: [],
      correctIndex: -1,
      solutionRoman: 'cha',
      writing: {
        id: 'writing:de_to_th:v3',
        vocabId: 'v3',
        direction: 'de_to_th',
        language: 'th',
        shown: 'Tee',
        shownHint: null,
        targets: ['ชา'],
        solution: 'ชา · cha',
        extras: [],
      },
    },
  ];

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ChapterCheckRunner
        chapter={chapter}
        direction="de_to_th"
        kind="first"
        record={null}
        onResult={async () => null}
        onNextChapter={() => {}}
        onExit={() => {}}
      />
    );
  });

  await act(async () => { button(renderer, 'chapterCheck.start')!.props.onPress(); });

  // Lesehilfe-Umschalter sichtbar für Thai und blendet roman aus.
  expect(JSON.stringify(renderer.toJSON())).toContain('khao');
  const toggleBtn = pressByText(renderer, translate('en', 'readingAid.hide'));
  expect(toggleBtn).toBeTruthy();
  await act(async () => { await toggleBtn.props.onPress(); });
  expect(JSON.stringify(renderer.toJSON())).not.toContain('khao');
  expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'readingAid.show'));

  // Lesehilfe wieder einschalten.
  await act(async () => { await saveReadingAid(true); });
  expect(JSON.stringify(renderer.toJSON())).toContain('khao');

  // Frage 1 (MC word): darf rateCard NICHT aufrufen.
  const q1Wrong = renderer.root.findAll((n) => n.props.accessibilityLabel === 'Wasser' && typeof n.props.onPress === 'function')[0];
  await act(async () => { q1Wrong.props.onPress(); });
  expect(rateCard).not.toHaveBeenCalled();
  await act(async () => { button(renderer, 'common.next')!.props.onPress(); });

  // Frage 2 (write, falsch): rateCard(..., 1).
  await act(async () => { renderer.root.findByType(TextInput).props.onChangeText('กาแฟ'); });
  await act(async () => { button(renderer, 'writing.check')!.props.onPress(); });
  expect(rateCard).toHaveBeenCalledTimes(1);
  expect(jest.mocked(rateCard).mock.calls[0][0].vocabId).toBe('v2');
  expect(jest.mocked(rateCard).mock.calls[0][1]).toBe(1);
  await act(async () => { button(renderer, 'common.next')!.props.onPress(); });

  // Frage 3 (write, richtig): rateCard(..., 3), niemals 4.
  await act(async () => { renderer.root.findByType(TextInput).props.onChangeText('ชา'); });
  await act(async () => { button(renderer, 'writing.check')!.props.onPress(); });
  expect(rateCard).toHaveBeenCalledTimes(2);
  expect(jest.mocked(rateCard).mock.calls[1][0].vocabId).toBe('v3');
  expect(jest.mocked(rateCard).mock.calls[1][1]).toBe(3);
  await act(async () => { button(renderer, 'common.next')!.props.onPress(); });

  // Fehlerliste: Lösung inkl. roman UND eigene Antwort.
  const summary = JSON.stringify(renderer.toJSON());
  expect(summary).toContain('ข้าว (khao) — Reis');
  expect(summary).toContain('น้ำ · nam');
  expect(summary).toContain(translate('en', 'chapterCheck.yourAnswer', { answer: 'Wasser' }));
  expect(summary).toContain(translate('en', 'chapterCheck.yourAnswer', { answer: 'กาแฟ' }));

  // Umschalter auf der Auswertungsseite verbirgt roman auch in der Fehlerliste.
  const summaryToggle = pressByText(renderer, translate('en', 'readingAid.hide'));
  await act(async () => { await summaryToggle.props.onPress(); });
  const hiddenSummary = JSON.stringify(renderer.toJSON());
  expect(hiddenSummary).not.toContain('ข้าว (khao)');
  expect(hiddenSummary).not.toContain('น้ำ · nam');
  expect(hiddenSummary).toContain('น้ำ');

  await act(async () => renderer.unmount());
});

it('zeigt keinen Lesehilfe-Umschalter für Sprachen ohne eigene Schrift', async () => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ChapterCheckRunner
        chapter={chapter}
        direction="de_to_en"
        kind="first"
        record={null}
        onResult={async () => null}
        onNextChapter={() => {}}
        onExit={() => {}}
      />
    );
  });
  await act(async () => { button(renderer, 'chapterCheck.start')!.props.onPress(); });
  const text = JSON.stringify(renderer.toJSON());
  expect(text).not.toContain(translate('en', 'readingAid.hide'));
  expect(text).not.toContain(translate('en', 'readingAid.show'));
  await act(async () => renderer.unmount());
});
