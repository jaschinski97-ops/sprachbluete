import { Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { AufnahmeVergleich } from './aufnahme-vergleich';
import { ThemedButton } from './themed-button';
import { translate } from '@/lib/i18n';
import { hoere } from '@/lib/speaking/wiedergabe';
import { speichereAufnahme } from '@/lib/speaking/eigene-aufnahme';
import type { CapturedPcm } from '@/lib/speaking/microphone-capture';
import { spracherkennung } from '@/lib/speaking/recognition';

const mockFreigeben = jest.fn();
const mockLadeSprache = jest.fn();

jest.mock('@/lib/audio', () => ({
  findePronunciationClip: jest.fn(async () => null),
}));
jest.mock('@/lib/speaking/vorbild-kurven', () => ({
  vorbildKurve: jest.fn(async () => null),
}));
jest.mock('@/lib/speaking/wiedergabe', () => ({
  hoere: jest.fn(async () => true),
  stoppeHoeren: jest.fn(async () => {}),
}));
jest.mock('@/lib/speaking/eigene-aufnahme', () => ({
  speichereAufnahme: jest.fn(() => ({ uri: 'file:///tmp/test.wav', dauerMs: 500, freigeben: mockFreigeben })),
}));
jest.mock('@/lib/speaking/recognition', () => ({
  ...jest.requireActual('@/lib/speaking/recognition'),
  spracherkennung: jest.fn(),
}));

const pcm = (seed: number): CapturedPcm => ({
  samples: new Float32Array([seed, seed]),
  sampleRate: 16_000,
  durationMs: 500,
  reachedLimit: false,
});

const originalOS = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
  jest.mocked(spracherkennung).mockReturnValue({
    verfuegbar: true,
    art: 'geraet',
    bereitschaft: jest.fn(async () => 'laden-moeglich' as const),
    erkenneDatei: jest.fn(async () => []),
    ladeSprache: mockLadeSprache,
  });
});

afterEach(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
});

it('saves recording in an effect (not render) and releases it on unmount (S-12)', async () => {
  const rec = pcm(0.1);
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<AufnahmeVergleich text="Hallo" sprache="de" aufnahme={rec} kompakt />);
  });
  expect(speichereAufnahme).toHaveBeenCalledTimes(1);
  await act(async () => renderer.unmount());
  expect(mockFreigeben).toHaveBeenCalledTimes(1);
});

it('recovers from ladeSprache errors instead of hanging on loading (S-12)', async () => {
  mockLadeSprache.mockRejectedValueOnce(new Error('offline'));
  const rec = pcm(0.2);
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<AufnahmeVergleich text="Hallo" sprache="de" aufnahme={rec} kompakt />);
  });
  const loadBtn = () => renderer.root.findAllByType(ThemedButton).find((n) => n.props.label === translate('en', 'vergleich.spracheLaden'));
  expect(loadBtn()).toBeTruthy();
  await act(async () => { await loadBtn()!.props.onPress(); });
  expect(mockLadeSprache).toHaveBeenCalledTimes(1);
  expect(loadBtn()).toBeTruthy();
  await act(async () => renderer.unmount());
});

it('keeps selection on newer play run when aborted same-kind run resolves (hoerLaufRef)', async () => {
  const resolvers: ((ok: boolean) => void)[] = [];
  jest.mocked(hoere).mockImplementation(() => new Promise<boolean>((r) => { resolvers.push(r); }));
  const rec = pcm(0.3);
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<AufnahmeVergleich text="Hallo" sprache="de" aufnahme={rec} kompakt />);
  });
  const btn = () => renderer.root.findAll((n) => n.props.accessibilityRole === 'button' && n.props.accessibilityState?.selected !== undefined)[0];
  await act(async () => { btn().props.onPress(); });
  await act(async () => { btn().props.onPress(); });
  expect(btn().props.accessibilityState.selected).toBe(true);
  await act(async () => { resolvers[0](true); });
  expect(btn().props.accessibilityState.selected).toBe(true);
  await act(async () => { resolvers[1](true); });
  expect(btn().props.accessibilityState.selected).toBe(false);
  await act(async () => renderer.unmount());
});

it('hides previous recording word chips immediately when switching aufnahme A -> B', async () => {
  jest.mocked(spracherkennung).mockReturnValue({
    verfuegbar: true,
    art: 'geraet',
    bereitschaft: jest.fn(async () => 'bereit' as const),
    erkenneDatei: jest.fn()
      .mockResolvedValueOnce(['Hallo'])
      .mockImplementationOnce(() => new Promise(() => {})),
  });
  const recA = pcm(0.4);
  const recB = pcm(0.5);
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<AufnahmeVergleich text="Hallo" sprache="de" aufnahme={recA} kompakt />);
  });
  expect(JSON.stringify(renderer.toJSON())).toContain('Hallo');
  // Switch synchronously without flushing microtasks/effects: chips from A must not stay visible under B.
  await act(async () => {
    renderer.update(<AufnahmeVergleich text="Hallo" sprache="de" aufnahme={recB} kompakt />);
  });
  expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'vergleich.woerterLaeuft'));
  expect(JSON.stringify(renderer.toJSON())).not.toContain(translate('en', 'vergleich.woerterHinweis'));
  await act(async () => renderer.unmount());
});

it('shows iOS privacy/download explanation when offline language is missing on iOS', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
  jest.mocked(spracherkennung).mockReturnValue({
    verfuegbar: true,
    art: 'geraet',
    bereitschaft: jest.fn(async () => 'nicht-verfuegbar' as const),
    erkenneDatei: jest.fn(async () => []),
  });
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<AufnahmeVergleich text="Hallo" sprache="de" aufnahme={pcm(0.6)} kompakt />);
  });
  const text = JSON.stringify(renderer.toJSON());
  expect(text).toContain(translate('en', 'recognition.iosOfflineExplain', { language: 'German' }));
  expect(text).not.toContain(translate('en', 'vergleich.spracheFehlt', { language: 'German' }));
  expect(text).not.toContain(translate('en', 'vergleich.spracheLaden'));
  await act(async () => renderer.unmount());
});

it('keeps Android missing-language hint and download button when language can be downloaded', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<AufnahmeVergleich text="Hallo" sprache="de" aufnahme={pcm(0.7)} kompakt />);
  });
  const text = JSON.stringify(renderer.toJSON());
  expect(text).toContain(translate('en', 'vergleich.spracheFehlt', { language: 'German' }));
  expect(text).not.toContain(translate('en', 'recognition.iosOfflineExplain', { language: 'German' }));
  expect(text).toContain(translate('en', 'vergleich.spracheLaden'));
  await act(async () => renderer.unmount());
});
