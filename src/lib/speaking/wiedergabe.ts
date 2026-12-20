import type { AudioPlayer } from 'expo-audio';

import {
  findePronunciationClip,
  registerExternalPlaybackStopper,
  sprichBisEnde,
  stopBuiltInPlayback,
  type SpeechLanguage,
} from '../audio';

/**
 * Hören im Shadowing-Vergleich (28.10.2026): Vorbild, eigene Aufnahme, und
 * beides im Wechsel. Anders als `playPronunciation` wartet jede Wiedergabe
 * hier bis zum Ende — nur so laufen „Vorbild → ich → Vorbild“ nacheinander.
 * Ein neuer Knopfdruck bricht die laufende Folge ab (`Lauf`-Zähler).
 */

let aktiverPlayer: AudioPlayer | null = null;
let aktivesAbo: { remove(): void } | null = null;
let aktivesEnde: (() => void) | null = null;
let lauf = 0;

function gibFrei(): void {
  const player = aktiverPlayer;
  const abo = aktivesAbo;
  const ende = aktivesEnde;
  aktiverPlayer = null;
  aktivesAbo = null;
  aktivesEnde = null;
  if (abo) {
    try {
      abo.remove();
    } catch {}
  }
  if (player) {
    try {
      player.pause();
    } catch {}
    try {
      player.remove();
    } catch {}
  }
  // Laufendes Wiedergabe- oder Wartepromise sofort auflösen und seinen Timer räumen.
  ende?.();
}

registerExternalPlaybackStopper(() => {
  lauf++;
  gibFrei();
});

function warte(ms: number): Promise<void> {
  return new Promise((weiter) => {
    let erledigt = false;
    const ende = () => {
      if (erledigt) return;
      erledigt = true;
      clearTimeout(uhr);
      if (aktivesEnde === ende) aktivesEnde = null;
      weiter();
    };
    const uhr = setTimeout(ende, ms);
    aktivesEnde = ende;
  });
}

/** Spielt eine Datei (URI) und kehrt erst nach ihrem Ende zurück. */
export function spieleDateiBisEnde(uri: string, maxMs = 20_000): Promise<void> {
  gibFrei();
  return new Promise((fertig) => {
    const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
    let erledigt = false;
    let player: AudioPlayer | null = null;
    const ende = () => {
      if (erledigt) return;
      erledigt = true;
      clearTimeout(uhr);
      if (aktivesEnde === ende) aktivesEnde = null;
      if (player && aktiverPlayer === player) gibFrei();
      fertig();
    };
    const uhr = setTimeout(ende, maxMs);
    try {
      player = createAudioPlayer({ uri });
    } catch {
      clearTimeout(uhr);
      fertig();
      return;
    }
    aktiverPlayer = player;
    aktivesEnde = ende;
    try {
      aktivesAbo = player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish || status.error !== null) ende();
      });
      if (erledigt) return;
      player.play();
    } catch {
      ende();
    }
  });
}

/** Vorbild bis zum Ende: Clip wie überall, sonst die Gerätestimme. */
export async function spieleVorbildBisEnde(
  text: string,
  sprache: SpeechLanguage,
  noch: () => boolean = () => true
): Promise<void> {
  const clip = await findePronunciationClip({ text, language: sprache, purpose: 'sentence' });
  if (!noch()) return;
  if (clip) await spieleDateiBisEnde(clip.uri);
  else await sprichBisEnde(text, sprache);
}

export type HoerArt = 'vorbild' | 'ich' | 'wechsel';

/**
 * Startet eine Hörfolge. `aufnahmeUri` fehlt → nur das Vorbild ist hörbar.
 * Liefert `true`, wenn die Folge zu Ende lief (nicht abgebrochen wurde).
 */
export async function hoere(art: HoerArt, text: string, sprache: SpeechLanguage, aufnahmeUri: string | null): Promise<boolean> {
  const meinLauf = ++lauf;
  await stoppeHoeren(false);
  const noch = () => meinLauf === lauf;
  if (!noch()) return false;
  const schritte: (() => Promise<void>)[] =
    art === 'vorbild' || !aufnahmeUri
      ? [() => spieleVorbildBisEnde(text, sprache, noch)]
      : art === 'ich'
        ? [() => spieleDateiBisEnde(aufnahmeUri)]
        : [
            () => spieleVorbildBisEnde(text, sprache, noch),
            () => spieleDateiBisEnde(aufnahmeUri),
            () => spieleVorbildBisEnde(text, sprache, noch),
          ];
  for (const [nr, schritt] of schritte.entries()) {
    if (!noch()) return false;
    if (nr > 0) await warte(350);
    if (!noch()) return false;
    await schritt();
  }
  return noch();
}

/** Bricht jede laufende Hörfolge ab. */
export async function stoppeHoeren(neuerLauf = true): Promise<void> {
  if (neuerLauf) lauf++;
  gibFrei();
  await stopBuiltInPlayback().catch(() => {});
}
