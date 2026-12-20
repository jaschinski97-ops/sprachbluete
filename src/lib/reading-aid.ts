import { useSyncExternalStore } from 'react';

import { DataStore, getStore } from '@/lib/storage';

/**
 * Lesehilfe (Umschrift / Pinyin / Romaji) ein- oder ausblenden.
 *
 * Ein Modul-Speicher wie `lib/appearance`: Die Anzeige bleibt in jeder Übung
 * und jeder Karte konsistent, ohne einen Kontext durchreichen zu müssen.
 * Standard ist `true` (an), damit Einsteiger die Lesehilfe sofort sehen.
 */
const SCHLUESSEL = 'reading-aid';

let aktuell = true;
const hoerer = new Set<() => void>();

function setze(wert: boolean) {
  if (wert === aktuell) return;
  aktuell = wert;
  for (const hoererFn of hoerer) hoererFn();
}

export function normalizeReadingAid(wert: unknown): boolean {
  return typeof wert === 'boolean' ? wert : true;
}

export function getReadingAid(): boolean {
  return aktuell;
}

export function subscribeReadingAid(fn: () => void): () => void {
  hoerer.add(fn);
  return () => {
    hoerer.delete(fn);
  };
}

/** Liest die gespeicherte Wahl beim Start; ohne Speicherstand gilt `true`. */
export async function loadReadingAid(store?: DataStore): Promise<boolean> {
  const db = store ?? (await getStore());
  const wert = normalizeReadingAid(await db.get<boolean>('meta', SCHLUESSEL));
  setze(wert);
  return wert;
}

/** Übernimmt die Wahl sofort und speichert sie. */
export async function saveReadingAid(visible: boolean, store?: DataStore): Promise<void> {
  setze(visible);
  const db = store ?? (await getStore());
  await db.put('meta', SCHLUESSEL, visible);
}

/** Die aktuelle Wahl, mit Neuzeichnen bei jeder Änderung. */
export function useReadingAid(): boolean {
  return useSyncExternalStore(subscribeReadingAid, getReadingAid, getReadingAid);
}

/** Nur für Tests: zurück auf `true`, ohne Speicher. */
export function resetReadingAidForTests(): void {
  aktuell = true;
  for (const hoererFn of hoerer) hoererFn();
}
