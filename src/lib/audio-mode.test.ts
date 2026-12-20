const mockSetAudioModeAsync = jest.fn<Promise<void>, [unknown]>();

jest.mock('expo-audio', () => ({
  setAudioModeAsync: (mode: unknown) => mockSetAudioModeAsync(mode),
}));

import { Platform } from 'react-native';

import {
  applyAudioMode,
  DUPLEX_AUDIO_MODE,
  PLAYBACK_AUDIO_MODE,
  restorePlaybackAudioMode,
} from './audio-mode';

describe('audio-mode (I-5)', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    mockSetAudioModeAsync.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
  });

  it('serialisiert Aufrufe und ueberspringt veraltete Modi', async () => {
    const releaseRef: { fn: (() => void) | null } = { fn: null };
    let markFirstStarted!: () => void;
    const firstStarted = new Promise<void>((resolve) => {
      markFirstStarted = resolve;
    });
    const applied: unknown[] = [];
    mockSetAudioModeAsync.mockImplementationOnce(
      (mode) =>
        new Promise<void>((resolve) => {
          applied.push(mode);
          releaseRef.fn = resolve;
          markFirstStarted();
        })
    );
    mockSetAudioModeAsync.mockImplementation(async (mode) => {
      applied.push(mode);
    });

    const p1 = restorePlaybackAudioMode();
    let p2: Promise<void> = Promise.resolve();
    let p3: Promise<void> = Promise.resolve();

    try {
      await firstStarted;
      expect(applied).toEqual([PLAYBACK_AUDIO_MODE]);
      p2 = applyAudioMode(DUPLEX_AUDIO_MODE);
      p3 = restorePlaybackAudioMode();
    } finally {
      releaseRef.fn?.();
    }
    await Promise.all([p1, p2, p3]);

    // p2 ist durch p3 veraltet und darf den finalen Modus nicht mehr ueberschreiben.
    expect(applied).toEqual([PLAYBACK_AUDIO_MODE, PLAYBACK_AUDIO_MODE]);
  });

  it('reicht Fehler nur bei throwOnError weiter', async () => {
    mockSetAudioModeAsync.mockRejectedValue(new Error('audio busy'));
    await expect(restorePlaybackAudioMode()).resolves.toBeUndefined();
    await expect(applyAudioMode(DUPLEX_AUDIO_MODE, { throwOnError: true })).rejects.toThrow('audio busy');
  });

  it('macht im Web nichts', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    await applyAudioMode(DUPLEX_AUDIO_MODE, { throwOnError: true });
    expect(mockSetAudioModeAsync).not.toHaveBeenCalled();
  });
});
