import { createAudioPlayer } from 'expo-audio';

import {
  playPronunciation,
  registerPronunciationClipLookup,
  setPronunciationBackend,
  stopPronunciation,
} from '../audio';
import { hoere, spieleDateiBisEnde, spieleVorbildBisEnde, stoppeHoeren } from './wiedergabe';

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(),
}));

type StatusCallback = (status: { didJustFinish?: boolean; error?: string | null }) => void;

function makeFakePlayer() {
  let listener: StatusCallback | null = null;
  const removeSub = jest.fn();
  const player = {
    addListener: jest.fn((_event: string, cb: StatusCallback) => {
      listener = cb;
      return { remove: removeSub };
    }),
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
  };
  return {
    player,
    removeSub,
    emit: (status: { didJustFinish?: boolean; error?: string | null }) => listener?.(status),
  };
}

describe('wiedergabe (I-3)', () => {
  const typedCreatePlayer = createAudioPlayer as unknown as jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    typedCreatePlayer.mockReset();
    setPronunciationBackend({
      async playAsset() {},
      async speak() {},
      async stop() {},
      async availableLocales() {
        return [];
      },
    });
    registerPronunciationClipLookup(null);
  });

  afterEach(async () => {
    await stoppeHoeren();
    registerPronunciationClipLookup(null);
    setPronunciationBackend(null);
    jest.useRealTimers();
  });

  it('gibFrei() loest das laufende Promise auf, entfernt das Listener-Abo und raeumt den Timer', async () => {
    const first = makeFakePlayer();
    const second = makeFakePlayer();
    typedCreatePlayer.mockReturnValueOnce(first.player).mockReturnValueOnce(second.player);

    const p1 = spieleDateiBisEnde('file:///one.wav', 20_000);
    expect(jest.getTimerCount()).toBe(1);

    const p2 = spieleDateiBisEnde('file:///two.wav', 20_000);
    await p1;
    expect(first.removeSub).toHaveBeenCalledTimes(1);
    expect(first.player.pause).toHaveBeenCalledTimes(1);
    expect(first.player.remove).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(1);

    second.emit({ didJustFinish: true, error: null });
    await p2;
    expect(second.removeSub).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('prueft noch() nach await findePronunciationClip (kein Geister-Audio)', async () => {
    let resolveLookup!: (clip: { uri: string; id: string } | null) => void;
    let markLookupStarted!: () => void;
    const lookupStarted = new Promise<void>((resolve) => {
      markLookupStarted = resolve;
    });
    registerPronunciationClipLookup(
      () =>
        new Promise((resolve) => {
          resolveLookup = resolve;
          markLookupStarted();
        })
    );
    const fake = makeFakePlayer();
    typedCreatePlayer.mockReturnValue(fake.player);

    const run = hoere('vorbild', 'Hallo', 'de', null);
    await lookupStarted;
    await stoppeHoeren();
    resolveLookup({ uri: 'file:///ghost.mp3', id: 'c1' });

    await expect(run).resolves.toBe(false);
    expect(typedCreatePlayer).not.toHaveBeenCalled();

    let active = true;
    let resolveDirect!: (clip: { uri: string; id: string } | null) => void;
    let markDirectStarted!: () => void;
    const directStarted = new Promise<void>((resolve) => {
      markDirectStarted = resolve;
    });
    registerPronunciationClipLookup(
      () =>
        new Promise((resolve) => {
          resolveDirect = resolve;
          markDirectStarted();
        })
    );
    const direct = spieleVorbildBisEnde('Hallo', 'de', () => active);
    await directStarted;
    active = false;
    resolveDirect({ uri: 'file:///ghost2.mp3', id: 'c2' });
    await direct;
    expect(typedCreatePlayer).not.toHaveBeenCalled();
  });

  it('stoppt eine laufende Wiedergabe, wenn audio.ts playPronunciation oder stopPronunciation startet', async () => {
    const fake = makeFakePlayer();
    typedCreatePlayer.mockReturnValue(fake.player);

    const p = spieleDateiBisEnde('file:///active.wav', 20_000);
    await playPronunciation({ text: 'Hallo', language: 'de' });
    await p;
    expect(fake.removeSub).toHaveBeenCalledTimes(1);
    expect(fake.player.pause).toHaveBeenCalledTimes(1);
    expect(fake.player.remove).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);

    const p2 = spieleDateiBisEnde('file:///active2.wav', 20_000);
    await stopPronunciation();
    await p2;
    expect(jest.getTimerCount()).toBe(0);
  });

  it('bricht die Pause zwischen zwei Wechsel-Schritten sofort ab', async () => {
    const first = makeFakePlayer();
    let markPlayStarted!: () => void;
    const playStarted = new Promise<void>((resolve) => {
      markPlayStarted = resolve;
    });
    first.player.play.mockImplementation(() => markPlayStarted());
    typedCreatePlayer.mockReturnValue(first.player);
    registerPronunciationClipLookup(() => ({ uri: 'file:///model.mp3', id: 'm1' }));

    const run = hoere('wechsel', 'Hallo', 'de', 'file:///me.wav');
    await playStarted;
    first.emit({ didJustFinish: true, error: null });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    // Jetzt läuft `warte(350)` (oder der Schritt wurde bereits beendet).
    await stoppeHoeren();
    await expect(run).resolves.toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });
});
