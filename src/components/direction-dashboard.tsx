import { useEffect, useState } from 'react';

import type { PairDirection } from '@/lib/languages/types';
import { DirectionSummary, summarizeDirection } from '@/lib/review-session';

export type DirectionSummaries = {
  summaries: DirectionSummary[] | null;
  error: string | null;
};

/**
 * Kennzahlen (fällig, gesamt, neu, gemeistert) je Lernrichtung — für genau
 * die Richtungen, die die Oberfläche zeigt.
 *
 * SPRACH-UMBAU 23.09.2026: Vorher wurde je SPRACHE über die deutsch-
 * geankerten Richtungen gezählt; auf nicht-deutschen Oberflächen (`en_to_th`
 * & Co.) standen die Ziele deshalb ohne Fällig-Zahl da.
 */
export function useDirectionSummariesFor(
  directions: readonly PairDirection[],
  enabled = true,
  /**
   * Neu zählen, ohne die alten Zahlen vorher wegzunehmen (09.11.2026): Die
   * Startseite zählt so nach jeder Übung neu, ohne dass die Zahlen flackern.
   */
  refreshKey = 0
): DirectionSummaries {
  const [state, setState] = useState<{
    schluessel: string;
    summaries: DirectionSummary[] | null;
    error: string | null;
  } | null>(null);
  // Effekt am Richtungs-Satz, nicht an der Array-Identität — die Liste wird
  // bei jedem Render neu gebaut.
  const schluessel = directions.join('|');

  useEffect(() => {
    if (!enabled || !schluessel) return;
    let cancelled = false;
    const liste = schluessel.split('|') as PairDirection[];
    // Nacheinander statt parallel: jede Zusammenfassung legt fehlende Karten
    // an, und parallele Schreibvorgänge auf denselben Speicher bringen nichts.
    (async () => {
      const ergebnis: DirectionSummary[] = [];
      for (const direction of liste) ergebnis.push(await summarizeDirection(direction));
      return ergebnis;
    })()
      .then((result) => {
        if (!cancelled) setState({ schluessel, summaries: result, error: null });
      })
      .catch((e) => {
        if (!cancelled) {
          setState((prev) => ({
            schluessel,
            summaries: prev?.schluessel === schluessel ? prev.summaries : null,
            error: e instanceof Error ? e.message : String(e),
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [schluessel, enabled, refreshKey]);

  const aktuelle = state?.schluessel === schluessel ? state : null;
  return {
    summaries: aktuelle?.summaries ?? null,
    error: aktuelle?.error ?? null,
  };
}
