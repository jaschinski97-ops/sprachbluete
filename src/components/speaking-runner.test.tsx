import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { SpeakingRunner } from './speaking-runner';
import { playPronunciation, stopPronunciation } from '@/lib/audio';
import { translate } from '@/lib/i18n';

const mockPrompts = [
  { id: 'p1', thai: 'กา', romanization: 'gaa', german: 'crow', targetTone: 'mid' as const, sourceVerified: false, source: null },
  { id: 'p2', thai: 'ข่า', romanization: 'kàa', german: 'galangal', targetTone: 'low' as const, sourceVerified: false, source: null },
];

jest.mock('@/lib/audio', () => ({
  playPronunciation: jest.fn(),
  stopPronunciation: jest.fn(async () => {}),
  isLanguageAvailable: jest.fn(async () => true),
}));
jest.mock('@/lib/speaking/session', () => ({
  buildSpeakingSession: jest.fn(async () => ({ prompts: mockPrompts })),
}));
jest.mock('@/hooks/use-microphone-capture', () => ({
  useMicrophoneCapture: () => ({
    status: 'idle',
    isRecording: false,
    elapsedMs: 0,
    error: null,
    lastCapture: null,
    start: jest.fn(async () => {}),
    stop: jest.fn(async () => null),
    cancel: jest.fn(),
    clear: jest.fn(),
  }),
}));

beforeEach(() => jest.clearAllMocks());

it('ignores stale playExample resolution after moving to the next word (S-17)', async () => {
  let resolvePlay!: (kind: 'asset' | 'tts' | 'unavailable') => void;
  jest.mocked(playPronunciation).mockImplementationOnce(() => new Promise((r) => { resolvePlay = r; }));

  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<SpeakingRunner direction="de_to_th" onExit={() => {}} />); });

  const playBtn = renderer.root.findAll((n) => n.props.accessibilityLabel === translate('en', 'speaking.playExample') && typeof n.props.onPress === 'function')[0];
  await act(async () => { playBtn.props.onPress(); });

  const nextBtn = renderer.root.findAll((n) => n.props.accessibilityLabel === translate('en', 'speaking.nextWord') && typeof n.props.onPress === 'function')[0];
  await act(async () => { nextBtn.props.onPress(); });

  await act(async () => { resolvePlay('asset'); });
  expect(JSON.stringify(renderer.toJSON())).not.toContain(translate('en', 'speaking.noticeClip'));
  await act(async () => renderer.unmount());
  expect(stopPronunciation).toHaveBeenCalled();
});
