import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ChapterCheckRunner } from './chapter-check-runner';
import { ThemedButton } from './themed-button';
import { stopPronunciation } from '@/lib/audio';
import { translate } from '@/lib/i18n';
import type { LearningChapter } from '@/lib/learning-path';
import { recordWordPractice } from '@/lib/word-practice';

const mockQuestions = [
  {
    id: 'q1',
    kind: 'word' as const,
    prompt: 'hello',
    options: ['hallo', 'tschüss'],
    correctIndex: 0,
    vocabId: 'v1',
  },
  {
    id: 'q2',
    kind: 'sentence' as const,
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
jest.mock('@/lib/chapter-check', () => ({
  CHECK_PASS: 0.8,
  checkPassed: (correct: number, total: number) => total > 0 && correct / total >= 0.8,
  buildChapterCheck: () => mockQuestions,
}));

const chapter = { id: 'ch-1', title: 'Test', level: 'A1', situationIds: [], vocabIds: [] } as unknown as LearningChapter;

const button = (renderer: ReactTestRenderer, key: Parameters<typeof translate>[1]) =>
  renderer.root.findAllByType(ThemedButton).find((n) => n.props.label === translate('en', key));

beforeEach(() => jest.clearAllMocks());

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

  const nextBtn = button(renderer, 'common.next')!;
  await act(async () => {
    nextBtn.props.onPress();
    nextBtn.props.onPress();
  });
  // Question 2 should be active (not skipped past end).
  expect(JSON.stringify(renderer.toJSON())).toContain('good morning');

  const q2Option = renderer.root.findAll((n) => n.props.accessibilityLabel === 'guten morgen' && typeof n.props.onPress === 'function')[0];
  await act(async () => { q2Option.props.onPress(); });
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

  expect(onResult).toHaveBeenCalledTimes(1);
  expect(button(renderer, 'chapterCheck.retry')!.props.disabled).toBe(true);
  await act(async () => { resolveSave(null); });
  expect(button(renderer, 'chapterCheck.retry')!.props.disabled).toBe(false);
  await act(async () => renderer.unmount());
});
