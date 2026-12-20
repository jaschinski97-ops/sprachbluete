import { ohneWortabstand } from '../languages/definitions';
import type { LanguageCode } from '../languages/types';
import { vergleichsForm } from './recognition';

/**
 * Welche Wörter des Satzes hat die Spracherkennung gehört? (28.10.2026)
 *
 * Bewusst nur „erkannt“ / „nicht sicher erkannt“, nie „falsch“: Die
 * Erkennung selbst irrt, gerade bei Lernenden und bei Thai-Tönen. Gilt ein
 * Wort als erkannt, wenn es in IRGENDEINER der Varianten vorkommt.
 */

export type WortBefund = { wort: string; erkannt: boolean };

const ohneAkzente = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');

export function hatWortSegmenter(): boolean {
  return typeof Intl !== 'undefined' && typeof (Intl as { Segmenter?: unknown }).Segmenter === 'function';
}

/**
 * Thai/Chinesisch/Japanisch: Wörter per `Intl.Segmenter`; fehlt der Segmenter,
 * leer zurückgeben statt den ganzen Satz als einzelnes Wort falsch zu bewerten.
 */
export function satzWoerter(satz: string, sprache: LanguageCode): string[] {
  const sauber = satz.replace(/[.,!?;:¿¡"“”„()…–—，。？！：；、]/g, ' ').trim();
  if (!sauber) return [];
  if (ohneWortabstand(sprache)) {
    if (!hatWortSegmenter()) return [];
    const woerter: string[] = [];
    for (const teil of new Intl.Segmenter(sprache, { granularity: 'word' }).segment(sauber)) {
      if (teil.isWordLike) woerter.push(teil.segment);
    }
    return woerter;
  }
  return sauber.split(/\s+/).filter(Boolean);
}

export function pruefeWoerter(satz: string, varianten: readonly string[], sprache: LanguageCode): WortBefund[] {
  const woerter = satzWoerter(satz, sprache);
  if (ohneWortabstand(sprache)) {
    // Thai/Chinesisch/Japanisch ohne Leerzeichen vergleichen: Teilstring in irgendeiner Variante.
    const gehoert = varianten.map((v) => vergleichsForm(v).replace(/ /g, ''));
    return woerter.map((wort) => {
      const ziel = vergleichsForm(wort).replace(/ /g, '');
      return { wort, erkannt: ziel.length > 0 && gehoert.some((v) => v.includes(ziel)) };
    });
  }
  const gehoert = new Set(
    varianten.flatMap((v) => ohneAkzente(vergleichsForm(v)).split(' ')).filter(Boolean)
  );
  return woerter.map((wort) => {
    const teile = ohneAkzente(vergleichsForm(wort)).split(' ').filter(Boolean);
    return { wort, erkannt: teile.length > 0 && teile.every((t) => gehoert.has(t)) };
  });
}
