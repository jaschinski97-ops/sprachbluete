import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { TextInput } from 'react-native';
import { AdvancedLessonRunner } from './advanced-lesson-runner';
import { ThemedButton } from './themed-button';
import { ADVANCED_LESSONS } from '@/data/advanced-lessons';
import { translate } from '@/lib/i18n';
import { recordDrill } from '@/lib/review-log';
import { isLanguageAvailable, playPronunciationWithStatus, stopPronunciation } from '@/lib/audio';
import { writeMeta } from '@/lib/repository';

jest.mock('@/lib/repository', () => ({ readMeta: async (_key: string, fallback: unknown) => fallback, writeMeta: jest.fn(async () => {}) }));
jest.mock('@/lib/review-log', () => ({ recordDrill: jest.fn(async () => {}) }));
jest.mock('@/lib/audio', () => ({ hasPronunciationClip: async () => false, isLanguageAvailable: jest.fn(async () => true), stopPronunciation: jest.fn(async () => {}), playPronunciationWithStatus: jest.fn(async () => ({ kind: 'tts' })) }));

it('provides reading without dead listening buttons when neither clips nor a system voice are available', async () => {
  jest.mocked(isLanguageAvailable).mockResolvedValueOnce(false);
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<AdvancedLessonRunner direction="de_to_en" onExit={() => {}} />); });
  expect(renderer.root.findAllByType(ThemedButton).some(node => node.props.label === translate('en', 'advanced.listen', { index: 1, total: 3 }))).toBe(false);
  expect(JSON.stringify(renderer.toJSON())).toContain(ADVANCED_LESSONS.en.paragraphs[0]);
  expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'advanced.unavailable'));
  await act(async () => renderer.unmount());
});

it('records each comprehension answer once, without scoring free writing or completion', async () => {
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<AdvancedLessonRunner direction="th_to_de" onExit={() => {}} />); });
  const press = async (key: Parameters<typeof translate>[1]) => {
    const button = renderer.root.findAllByType(ThemedButton).find(node => node.props.label === translate('en', key));
    expect(button).toBeTruthy();
    await act(async () => { button!.props.onPress(); });
  };
  for (let i = 0; i < 3; i++) await press('common.next');
  for (let i = 0; i < 3; i++) {
    const option = renderer.root.findAll(node => node.props.accessibilityRole === 'button' && node.props.disabled === false)[ADVANCED_LESSONS.de.questions[i].correctIndex];
    await act(async () => { option.props.onPress(); });
    const next = renderer.root.findAllByType(ThemedButton).find(node => node.props.label === translate('en', 'common.next'))!;
    await act(async () => { next.props.onPress(); next.props.onPress(); });
  }
  expect(recordDrill).toHaveBeenCalledTimes(3);
  expect(recordDrill).toHaveBeenLastCalledWith(true, expect.any(Number), undefined, 'advanced', 'th_to_de');
  await press('common.next');
  await act(async () => renderer.root.findByType(TextInput).props.onChangeText('Mein lokaler Übungstext.'));
  await press('advanced.complete');
  expect(recordDrill).toHaveBeenCalledTimes(3);
  await act(async () => renderer.unmount());
});

it('guards completion double-press, ignores stale play result, and refreshes audioUnavailable on read (S-17)', async () => {
  jest.clearAllMocks();
  jest.mocked(isLanguageAvailable).mockResolvedValue(true);
  let resolvePlay!: (value: { kind: string }) => void;
  jest.mocked(playPronunciationWithStatus).mockImplementationOnce(() => new Promise((r) => { resolvePlay = r; }) as never);
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<AdvancedLessonRunner direction="de_to_en" onExit={() => {}} />); });
  const press = async (key: Parameters<typeof translate>[1]) => {
    const button = renderer.root.findAllByType(ThemedButton).find(node => node.props.label === translate('en', key));
    expect(button).toBeTruthy();
    await act(async () => { button!.props.onPress(); });
  };
  const listenBtn = renderer.root.findAllByType(ThemedButton).find(node => node.props.label === translate('en', 'advanced.listen', { index: 1, total: 3 }))!;
  await act(async () => { listenBtn.props.onPress(); });
  await press('common.next');
  expect(stopPronunciation).toHaveBeenCalled();
  // Stale unavailable response from paragraph 1 must not hide listen button for paragraph 2.
  await act(async () => { resolvePlay({ kind: 'unavailable' }); });
  expect(renderer.root.findAllByType(ThemedButton).some(node => node.props.label === translate('en', 'advanced.listen', { index: 2, total: 3 }))).toBe(true);

  await press('common.next');
  await press('common.next');
  for (let i = 0; i < 3; i++) {
    const option = renderer.root.findAll(node => node.props.accessibilityRole === 'button' && node.props.disabled === false)[ADVANCED_LESSONS.en.questions[i].correctIndex];
    await act(async () => { option.props.onPress(); });
    await press('common.next');
  }
  // Read phase should show listen buttons when voice is available.
  expect(renderer.root.findAllByType(ThemedButton).some(node => node.props.label === translate('en', 'advanced.listen', { index: 1, total: 3 }))).toBe(true);
  await press('common.next');

  let resolveWrite!: () => void;
  jest.mocked(writeMeta).mockImplementation(() => new Promise<void>((r) => { resolveWrite = r; }));
  await act(async () => renderer.root.findByType(TextInput).props.onChangeText('Draft text'));
  const completeBtn = renderer.root.findAllByType(ThemedButton).find(node => node.props.label === translate('en', 'advanced.complete'))!;
  await act(async () => {
    completeBtn.props.onPress();
    completeBtn.props.onPress();
  });
  expect(writeMeta).toHaveBeenCalledTimes(1);
  await act(async () => { resolveWrite(); });
  await act(async () => { resolveWrite(); });
  expect(writeMeta).toHaveBeenCalledTimes(2);
  await act(async () => renderer.unmount());
});
