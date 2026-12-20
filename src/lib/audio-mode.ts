import { Platform } from 'react-native';

/**
 * Normale Wiedergabe-Audiositzung der App.
 *
 * WARUM ÜBERHAUPT: Ohne ausdrückliche Einstellung läuft iOS in der
 * Kategorie `soloAmbient` — der Stumm-Schalter macht dann jede Aussprache
 * unhörbar. Außerdem stellt `AudioStream.start()` (expo-audio 57) die
 * Sitzung auf `.record`/`.measurement` und setzt sie beim Stopp NICHT
 * zurück: Nach einer Aufnahme blieben Clips und Gerätestimme stumm, bis die
 * App neu startet. Diese Funktion ist der eine Rückweg in den
 * Wiedergabemodus — beim App-Start und nach jeder Mikrofonaufnahme.
 *
 * Fehler werden bewusst geschluckt: Eine nicht umstellbare Sitzung darf
 * weder den Start noch das Beenden einer Aufnahme blockieren.
 */
export type AppAudioMode = { allowsRecording: boolean; playsInSilentMode: boolean };

export const PLAYBACK_AUDIO_MODE: AppAudioMode = { allowsRecording: false, playsInSilentMode: true };
export const DUPLEX_AUDIO_MODE: AppAudioMode = { allowsRecording: true, playsInSilentMode: true };

// Alle Umstellungen der iOS-Audiositzung laufen geordnet über eine Queue mit Generation,
// damit ein verspäteter früherer Aufruf keinen neueren Modus überschreibt.
let audioModeQueue: Promise<void> = Promise.resolve();
let audioModeGeneration = 0;

export function applyAudioMode(
  mode: AppAudioMode,
  options: { throwOnError?: boolean } = {}
): Promise<void> {
  // Im Browser gibt es keine Audiositzung; die Web-Aufnahme nutzt Web Audio.
  if (Platform.OS === 'web') return Promise.resolve();
  const generation = ++audioModeGeneration;
  const work = audioModeQueue.then(async () => {
    if (generation !== audioModeGeneration) return;
    const { setAudioModeAsync } = require('expo-audio') as typeof import('expo-audio');
    await setAudioModeAsync(mode);
  });
  audioModeQueue = work.then(
    () => undefined,
    () => undefined
  );
  if (options.throwOnError) return work;
  return work.catch(() => {
    // Siehe oben: nie blockieren.
  });
}

export function restorePlaybackAudioMode(): Promise<void> {
  return applyAudioMode(PLAYBACK_AUDIO_MODE);
}
