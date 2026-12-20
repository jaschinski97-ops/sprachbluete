import type { VocabEntry } from '@/data/vocab-types';

import { DAY_MS, retrievability } from './fsrs/fsrs';
import type { CardState, FSRSCardState } from './fsrs/types';
import { MemoryDataStore } from './storage';
import { loadTempoBest, saveTempoBest, TEMPO_MIN_RETRIEVABILITY, tempoItems, tempoWords } from './tempo-round';

const NOW = 100 * DAY_MS;

function word(id: string, term: string, german: string, language = 'en'): VocabEntry {
  return {
    id, term, german, language: language as VocabEntry['language'], romanization: term, partOfSpeech: 'noun',
    register: 'neutral', isConcrete: true, sourceVerified: false, syllables: [], generatedAt: 1,
  };
}

function card(
  vocabId: string,
  state: CardState,
  direction: FSRSCardState['direction'] = 'de_to_en',
  overrides: Partial<FSRSCardState> = {}
): FSRSCardState {
  return {
    vocabId, direction, state, difficulty: 5, stability: 10, due: NOW, lastReview: NOW - DAY_MS, reps: 3, lapses: 0,
    ...overrides,
  };
}

const WORDS = [
  word('w1', 'apple', 'Apfel'), word('w2', 'bread', 'Brot'), word('w3', 'water', 'Wasser'),
  word('w4', 'milk', 'Milch'), word('w5', 'tea', 'Tee'), word('w6', 'rice', 'Reis'),
  // Gleiche Bedeutung wie w1: gäbe zwei richtige Antworten.
  word('w7', 'apples', 'Apfel'),
  // Andere Lernsprache.
  word('x1', 'manzana', 'Apfel', 'es'),
];

test('nur sichere Wörter der Lernsprache, je Bedeutung eines', () => {
  const cards = [
    card('w1', 'review'), card('w2', 'mastered'), card('w3', 'learning'), card('w4', 'new'),
    card('w5', 'review', 'en_to_de'), card('w7', 'review'), card('x1', 'review'),
  ];
  const words = tempoWords(WORDS, cards, new Set(['w6']), 'de_to_en', NOW);
  expect(words.map((entry) => entry.entry.id)).toEqual(['w1', 'w2', 'w6']);
  expect(words.map((entry) => entry.meaning)).toEqual(['Apfel', 'Brot', 'Reis']);
});

test('schließt schwache Karten (R < 0,7) und blockierte Kapitelwörter aus', () => {
  const weakCard = card('w1', 'review', 'de_to_en', { stability: 1, lastReview: NOW - 10 * DAY_MS });
  const weakMastered = card('w2', 'mastered', 'de_to_en', { stability: 2, lastReview: NOW - 20 * DAY_MS });
  const learningPassed = card('w3', 'learning', 'de_to_en', { stability: 1, lastReview: NOW - DAY_MS });
  const weakPassed = card('w4', 'review', 'de_to_en', { stability: 1, lastReview: NOW - 10 * DAY_MS });
  const newPassed = card('w5', 'new', 'de_to_en', { stability: null, lastReview: null });
  const safeMastered = card('w6', 'mastered', 'de_to_en', { stability: 30, lastReview: NOW - 5 * DAY_MS });
  // Schwache Karte in einer ANDEREN Richtung darf nicht blockieren.
  const otherDirWeak = card('w5', 'learning', 'en_to_de', { stability: 0.4, lastReview: NOW - 10 * DAY_MS });

  expect(retrievability(weakCard, NOW)).toBeLessThan(TEMPO_MIN_RETRIEVABILITY);
  expect(retrievability(weakMastered, NOW)).toBeLessThan(TEMPO_MIN_RETRIEVABILITY);
  expect(retrievability(weakPassed, NOW)).toBeLessThan(TEMPO_MIN_RETRIEVABILITY);
  expect(retrievability(safeMastered, NOW)).toBeGreaterThanOrEqual(TEMPO_MIN_RETRIEVABILITY);

  const words = tempoWords(
    WORDS,
    [weakCard, weakMastered, learningPassed, weakPassed, newPassed, safeMastered, otherDirWeak],
    new Set(['w2', 'w3', 'w4', 'w5']),
    'de_to_en',
    NOW
  );
  expect(words.map((entry) => entry.entry.id)).toEqual(['w5', 'w6']);
});

test('akzeptiert genau an der Grenze R >= 0,7', () => {
  // Für R = 0,7 gilt 1 + (19/81) * t / S = 0,7^-2 = 100/49 => t / S = (51/49) * (81/19).
  const stability = 10;
  const elapsedAtThreshold = stability * (51 / 49) * (81 / 19);
  const atThreshold = card('w1', 'review', 'de_to_en', {
    stability,
    lastReview: NOW - elapsedAtThreshold * DAY_MS,
  });
  const justBelow = card('w2', 'review', 'de_to_en', {
    stability,
    lastReview: NOW - (elapsedAtThreshold + 0.5) * DAY_MS,
  });

  expect(retrievability(atThreshold, NOW)).toBeCloseTo(TEMPO_MIN_RETRIEVABILITY, 10);
  expect(retrievability(justBelow, NOW)).toBeLessThan(TEMPO_MIN_RETRIEVABILITY);

  const words = tempoWords(WORDS, [atThreshold, justBelow], new Set(), 'de_to_en', NOW);
  expect(words.map((entry) => entry.entry.id)).toEqual(['w1']);
});

test('jede Aufgabe hat genau eine richtige Antwort und kein Wort kommt zweimal direkt hintereinander', () => {
  const words = tempoWords(WORDS.slice(0, 6), [], new Set(WORDS.map((entry) => entry.id)), 'de_to_en', NOW);
  const items = tempoItems(words, 'de_to_en', 11, 120);
  expect(items).toHaveLength(120);
  const meaningOf = new Map(words.map((entry) => [entry.entry.id, entry.meaning]));
  items.forEach((item, index) => {
    expect(item.options[item.correctIndex]).toBe(meaningOf.get(item.vocabId));
    expect(item.options[1 - item.correctIndex]).not.toBe(meaningOf.get(item.vocabId));
    if (index > 0) expect(item.vocabId).not.toBe(items[index - 1].vocabId);
  });
  // Gleiche Aussaat, gleiche Runde.
  expect(tempoItems(words, 'de_to_en', 11, 120)).toEqual(items);
  expect(tempoItems(words.slice(0, 1), 'de_to_en', 11)).toEqual([]);
});

test('der Bestwert steigt nur', async () => {
  const store = new MemoryDataStore();
  await store.init();
  expect(await loadTempoBest('de_to_en', store)).toBe(0);
  expect(await saveTempoBest('de_to_en', 12, store)).toBe(12);
  expect(await saveTempoBest('de_to_en', 9, store)).toBe(12);
  expect(await loadTempoBest('de_to_en', store)).toBe(12);
  expect(await loadTempoBest('en_to_de', store)).toBe(0);
});
