import * as reviewSession from './review-session';
import { loadAllCardStates, seedVocabulary } from './repository';
import { loadReviewLog } from './review-log';
import { MemoryDataStore } from './storage';
import {
  buildWordList,
  checkWordListAnswer,
  compareMeaning,
  meaningTargets,
  ratingForAnswer,
  saveWordListAnswers,
  selectWordListWords,
  WORD_LIST_SIZE,
  wordListItem,
} from './word-list';

const T0 = Date.UTC(2026, 9, 24, 8);
const DAY = 24 * 60 * 60 * 1000;

async function freshStore() {
  const store = new MemoryDataStore();
  await store.init();
  await seedVocabulary(store);
  return store;
}

describe('Bedeutung prüfen', () => {
  it('nimmt jede Bedeutung einer Aufzählung', () => {
    expect(meaningTargets('setengah, separuh')).toEqual(['setengah, separuh', 'setengah', 'separuh']);
    expect(compareMeaning('separuh', 'setengah, separuh', 'id')).toEqual({ correct: true, exact: true });
  });

  it('übersieht Großschreibung, Artikel und Klammern', () => {
    expect(compareMeaning('haus', 'das Haus', 'de').exact).toBe(true);
    expect(compareMeaning('Haus', 'Haus', 'de').exact).toBe(true);
    expect(compareMeaning('eat', 'to eat', 'en').exact).toBe(true);
    expect(compareMeaning('ich', 'ich (männlicher Sprecher)', 'de').exact).toBe(true);
  });

  it('zählt fehlende Akzente und kleine Vertipper als richtig, nicht genau', () => {
    expect(compareMeaning('mot nua', 'một nửa', 'vi')).toEqual({ correct: true, exact: false });
    expect(compareMeaning('Halfte', 'Hälfte', 'de')).toEqual({ correct: true, exact: false });
    expect(compareMeaning('Fruehstuck', 'Frühstück', 'de').correct).toBe(true);
  });

  it('lässt kurze Wörter und Zeichenschriften ohne Toleranz', () => {
    expect(compareMeaning('Hut', 'Hund', 'de').correct).toBe(false);
    expect(compareMeaning('苹', '苹果', 'zh').correct).toBe(false);
    expect(compareMeaning('', 'Apfel', 'de').correct).toBe(false);
    expect(compareMeaning('Birne', 'Apfel', 'de').correct).toBe(false);
  });

  it('erhält Thai-, Hindi- und Bengali-Zeichen und vergibt keine Toleranz bei leerzeichenlosen Schriften (L-7)', () => {
    expect(compareMeaning('กิ', 'กุ', 'th').correct).toBe(false);
    expect(compareMeaning('का', 'कि', 'hi').correct).toBe(false);
    expect(compareMeaning('কা', 'কি', 'bn').correct).toBe(false);
    expect(compareMeaning('สวัสดี ครั', 'สวัสดี ครับ', 'th').correct).toBe(false);
    expect(compareMeaning('我 爱 你 啊 吧', '我 爱 你 啊 呢', 'zh').correct).toBe(false);
    expect(compareMeaning('apfelkuchn', 'Apfelkuchen', 'de')).toEqual({ correct: true, exact: false });
  });

  it('erkennt italienische Artikel und Elisionen inkl. typografischem Apostroph (L-8)', () => {
    expect(compareMeaning('acqua', "l'acqua", 'it').exact).toBe(true);
    expect(compareMeaning('acqua', 'l’acqua', 'it').exact).toBe(true);
    expect(compareMeaning('amica', "un'amica", 'it').exact).toBe(true);
    expect(compareMeaning('casa', 'la casa', 'it').exact).toBe(true);
    expect(compareMeaning('zaino', 'uno zaino', 'it').exact).toBe(true);
    expect(compareMeaning('amici', 'gli amici', 'it').exact).toBe(true);
  });

  it('zeigt für Japanisch Kana und Romaji über readingOf (L-13)', () => {
    const item = wordListItem({
      id: 'ja-taberu',
      language: 'ja',
      term: '食べる',
      kana: 'たべる',
      romanization: 'taberu',
      german: 'essen',
      partOfSpeech: 'verb',
      register: 'neutral',
      isConcrete: true,
      sourceVerified: false,
      syllables: [],
      generatedAt: 1,
    }, 'de_to_ja');
    expect(item.roman).toBe('たべる · taberu');
  });
});

describe('Auswahl der nächsten 20', () => {
  const words = Array.from({ length: 30 }, (_, index) => `w${index}`);
  const card = (vocabId: string, lastReview: number, stability: number) => ({
    vocabId,
    direction: 'de_to_th' as const,
    due: lastReview + stability * DAY,
    stability,
    difficulty: 5,
    reps: 1,
    lapses: 0,
    state: 2 as const,
    lastReview,
  });

  it('nimmt neue Wörter in Häufigkeitsreihenfolge', () => {
    const chosen = selectWordListWords(words, { idOf: (id) => id, cards: new Map(), now: T0, size: 20 });
    expect(chosen).toEqual(words.slice(0, 20));
  });

  it('stellt wacklige Wörter vor neue und sichere ans Ende', () => {
    const cards = new Map([
      ['w0', card('w0', T0 - DAY, 30)],
      ['w25', card('w25', T0 - 20 * DAY, 1)],
    ]);
    const chosen = selectWordListWords(words, { idOf: (id) => id, cards: cards as never, now: T0, size: 30 });
    expect(chosen[0]).toBe('w25');
    expect(chosen[chosen.length - 1]).toBe('w0');
  });
});

describe('Wortliste mit Karten', () => {
  it('stellt 20 verschiedene Wörter mit Bedeutung zusammen', async () => {
    const store = await freshStore();
    const list = await buildWordList({ direction: 'de_to_th', store, now: T0, seed: 1 });
    expect(list.items).toHaveLength(WORD_LIST_SIZE);
    expect(new Set(list.items.map((item) => item.vocabId)).size).toBe(WORD_LIST_SIZE);
    for (const item of list.items) {
      expect(item.word.trim()).not.toBe('');
      expect(item.meaning.trim()).not.toBe('');
    }
  });

  it('bewertet wie beschrieben und schreibt die Karte fort', async () => {
    const store = await freshStore();
    const list = await buildWordList({ direction: 'de_to_th', store, now: T0, seed: 1 });
    const [first, second] = list.items;
    const right = checkWordListAnswer(first, 'meaning', first.meaning);
    const wrong = checkWordListAnswer(second, 'meaning', 'xyz');
    expect(right.correct).toBe(true);
    expect(ratingForAnswer(right, 'meaning')).toBe(2);
    expect(ratingForAnswer(wrong, 'meaning')).toBe(1);
    expect(ratingForAnswer({ ...wrong, accepted: true }, 'meaning')).toBe(2);

    const written = checkWordListAnswer(first, 'word', first.writing.targets[0]);
    expect(written.exact).toBe(true);
    expect(ratingForAnswer(written, 'word')).toBe(3);

    await saveWordListAnswers([right, wrong], 'meaning', { store, now: T0 });
    const cards = await loadAllCardStates(store);
    expect(cards.find((item) => item.vocabId === first.vocabId)?.lastReview).toBe(T0);
    expect(cards.find((item) => item.vocabId === second.vocabId)?.lapses ?? 0).toBeGreaterThanOrEqual(0);
    const log = await loadReviewLog(store);
    expect(log.reduce((sum, day) => sum + day.total, 0)).toBe(2);
  });

  it('holt ein falsches Wort in der nächsten Liste wieder nach vorn', async () => {
    const store = await freshStore();
    const list = await buildWordList({ direction: 'de_to_th', store, now: T0, seed: 1 });
    const answers = list.items.map((item, index) => checkWordListAnswer(item, 'word', index === 0 ? 'falsch' : item.writing.targets[0]));
    await saveWordListAnswers(answers, 'word', { store, now: T0 });
    const next = await buildWordList({ direction: 'de_to_th', store, now: T0 + 60 * 60 * 1000, seed: 2 });
    const ids = next.items.map((item) => item.vocabId);
    expect(ids).toContain(list.items[0].vocabId);
    // Die richtig geschriebenen kommen nicht sofort wieder.
    expect(ids.filter((id) => list.items.slice(1).some((item) => item.vocabId === id))).toHaveLength(0);
  });

  it('ergänzt unterschiedliche Beispiel-Hinweise bei doppelten Bedeutungen in derselben Liste', async () => {
    const store = await freshStore();
    const spy = jest.spyOn(reviewSession, 'ensureCardStates').mockResolvedValueOnce({
      entries: [
        {
          id: 'fr-elle',
          language: 'fr',
          term: 'elle',
          romanization: '/ɛl/',
          german: 'sie',
          translations: { de: 'sie' },
          exampleGerman: 'Sie arbeitet in einem Laden.',
          exampleTranslations: { de: 'Sie arbeitet in einem Laden.' },
          partOfSpeech: 'pronoun',
          register: 'neutral',
          isConcrete: false,
          sourceVerified: false,
          syllables: [],
          generatedAt: 1,
        },
        {
          id: 'fr-ils',
          language: 'fr',
          term: 'ils',
          romanization: '/il/',
          german: 'sie',
          translations: { de: 'sie' },
          exampleGerman: 'Sie kommen aus Japan.',
          exampleTranslations: { de: 'Sie kommen aus Japan.' },
          partOfSpeech: 'pronoun',
          register: 'neutral',
          isConcrete: false,
          sourceVerified: false,
          syllables: [],
          generatedAt: 2,
        },
        {
          id: 'fr-oui',
          language: 'fr',
          term: 'oui',
          romanization: '/wi/',
          german: 'ja',
          translations: { de: 'ja' },
          exampleGerman: 'Ja, gerne.',
          exampleTranslations: { de: 'Ja, gerne.' },
          partOfSpeech: 'adverb',
          register: 'neutral',
          isConcrete: false,
          sourceVerified: false,
          syllables: [],
          generatedAt: 3,
        },
      ],
      cards: [],
    });
    try {
      const list = await buildWordList({ direction: 'de_to_fr', store, now: T0, seed: 1 });
      const elle = list.items.find((item) => item.vocabId === 'fr-elle')!;
      const ils = list.items.find((item) => item.vocabId === 'fr-ils')!;
      const oui = list.items.find((item) => item.vocabId === 'fr-oui')!;
      expect(elle.meaningHint).toBe('Sie arbeitet in einem Laden.');
      expect(ils.meaningHint).toBe('Sie kommen aus Japan.');
      expect(oui.meaningHint).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
