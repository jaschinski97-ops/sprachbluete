import { Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { RoleplayRunner } from './roleplay-runner';
import { ThemedButton } from './themed-button';
import { hasPronunciationClip, playPronunciationWithStatus } from '@/lib/audio';
import type { ConversationSituation } from '@/lib/conversation/types';
import { translate } from '@/lib/i18n';
import { spracherkennung } from '@/lib/speaking/recognition';

const baseSituation: ConversationSituation = {
  id: 'rp-1',
  level: 'A1',
  topic: 'greeting',
  direction: 'de_to_en',
  title: 'Scene 1',
  setting: 'Cafe',
  scriptTurns: [
    { speaker: 'partner', thai: 'Hello there', roman: '', german: 'Hallo!' },
    { speaker: 'learner', thai: 'Hi', roman: '', german: 'Hi!' },
    { speaker: 'partner', thai: 'Goodbye', roman: '', german: 'Tschüss!' },
  ],
  corrections: [],
  generatedAt: Date.UTC(2026, 8, 13),
  modelUsed: 'test',
};

let mockCurrentSituations: ConversationSituation[] = [baseSituation];

jest.mock('@/lib/repository', () => ({
  loadSituations: async () => mockCurrentSituations,
}));
jest.mock('@/lib/audio', () => ({
  hasPronunciationClip: jest.fn(async () => false),
  isLanguageAvailable: jest.fn(async () => true),
  playPronunciationWithStatus: jest.fn(async () => ({ kind: 'tts', label: '' })),
  stopPronunciation: jest.fn(async () => {}),
}));
jest.mock('@/lib/speaking/recognition', () => ({
  ERKENNUNGS_FEHLER_KEYS: {
    'nicht-erlaubt': 'production.recognitionDenied',
    'kein-netz': 'production.recognitionOffline',
    nichts: 'production.recognitionNothing',
    'sprache-fehlt': 'recognition.languageMissing',
  },
  spracherkennung: jest.fn(),
}));

const mockErkennen = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockCurrentSituations = [baseSituation];
  jest.mocked(spracherkennung).mockReturnValue({
    verfuegbar: true,
    art: 'geraet',
    erkennen: mockErkennen,
  });
});

it('shows all 50 dialogs instead of cutting at 40 (S-10)', async () => {
  mockCurrentSituations = Array.from({ length: 50 }, (_, i) => ({
    ...baseSituation,
    id: `rp-${i + 1}`,
    title: `Roleplay ${i + 1}`,
  }));
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<RoleplayRunner direction="de_to_en" onExit={() => {}} />); });
  const text = JSON.stringify(renderer.toJSON());
  expect(text).toContain('Roleplay 1');
  expect(text).toContain('Roleplay 45');
  expect(text).toContain('Roleplay 50');
  await act(async () => renderer.unmount());
});

it('guards double onWeiter, cancels pending play after unmount, and disables speak button while listening (S-16)', async () => {
  let resolveClip!: (found: boolean) => void;
  jest.mocked(hasPronunciationClip).mockImplementationOnce(() => new Promise((r) => { resolveClip = r; }));

  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<RoleplayRunner direction="de_to_en" situationId="rp-1" onExit={() => {}} />); });
  await act(async () => renderer.unmount());
  await act(async () => { resolveClip(true); });
  expect(playPronunciationWithStatus).not.toHaveBeenCalled();

  jest.mocked(hasPronunciationClip).mockResolvedValue(false);
  await act(async () => { renderer = create(<RoleplayRunner direction="de_to_en" situationId="rp-1" onExit={() => {}} />); });

  const nextBtn = renderer.root.findAllByType(ThemedButton).find((n) => n.props.label === translate('en', 'common.next'))!;
  await act(async () => {
    nextBtn.props.onPress();
    nextBtn.props.onPress();
  });
  // Should be on learner turn (step 2/3), not skipped to step 3/3.
  expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'roleplay.yourTurn'));

  let resolveRecognize!: (value: string | null) => void;
  mockErkennen.mockImplementationOnce(() => new Promise((r) => { resolveRecognize = r; }));
  const speakBtn = () => renderer.root.findAllByType(ThemedButton).find((n) =>
    n.props.label === translate('en', 'production.speakA11y') ||
    n.props.label === translate('en', 'production.listening')
  )!;
  expect(speakBtn().props.disabled).toBeFalsy();
  await act(async () => { speakBtn().props.onPress(); });
  expect(speakBtn().props.disabled).toBe(true);

  await act(async () => renderer.unmount());
  await act(async () => { resolveRecognize('Hi'); });
});

it('shows LanguagePalette toggle for languages with special characters and iOS offline explanation on missing language', async () => {
  mockCurrentSituations = [{ ...baseSituation, id: 'rp-fr', direction: 'de_to_fr' }];
  const originalOs = Platform.OS;
  Platform.OS = 'ios';
  mockErkennen.mockImplementationOnce(async ({ onFehler }: { onFehler?: (f: string) => void }) => {
    onFehler?.('sprache-fehlt');
    return null;
  });
  let renderer!: ReactTestRenderer;
  try {
    await act(async () => { renderer = create(<RoleplayRunner direction="de_to_fr" situationId="rp-fr" onExit={() => {}} />); });
    const nextBtn = renderer.root.findAllByType(ThemedButton).find((n) => n.props.label === translate('en', 'common.next'))!;
    await act(async () => { nextBtn.props.onPress(); });
    const paletteBtn = renderer.root.findAllByType(ThemedButton).find((n) =>
      n.props.label.startsWith(translate('en', 'writing.paletteToggle'))
    );
    expect(paletteBtn).toBeTruthy();
    const speakBtn = renderer.root.findAllByType(ThemedButton).find((n) =>
      n.props.label === translate('en', 'production.speakA11y')
    )!;
    await act(async () => { speakBtn.props.onPress(); });
    expect(JSON.stringify(renderer.toJSON())).toContain(
      translate('en', 'recognition.iosOfflineExplain', { language: 'French' })
    );
    await act(async () => renderer.unmount());
  } finally {
    Platform.OS = originalOs;
  }
});

it('hides duplicate back button on scene picker and active scene when showBack is false', async () => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<RoleplayRunner direction="de_to_en" showBack={false} onExit={() => {}} />);
  });
  expect(
    renderer.root.findAllByType(ThemedButton).filter((n) => n.props.label === translate('en', 'common.back'))
  ).toHaveLength(0);

  const sceneBtn = renderer.root.findAll((n) =>
    n.props.accessibilityRole === 'button' &&
    String(n.props.accessibilityLabel ?? '').includes('Scene 1')
  )[0];
  await act(async () => { sceneBtn!.props.onPress(); });
  expect(
    renderer.root.findAllByType(ThemedButton).filter((n) => n.props.label === translate('en', 'common.back'))
  ).toHaveLength(0);
  await act(async () => renderer.unmount());
});
