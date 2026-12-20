import { VOCABULARY_TH } from '@/test-fixtures/legacy-vocabulary';

import type { ConversationSituation } from './conversation/types';
import { chapterGrammarDrill, chaptersForDirection, finishChapter, finishedChapterIds, markStepPractised, practisedSteps } from './learning-path';
import { levelPartKey } from './learning-stages';
import { MemoryDataStore } from './storage';
import type { VocabEntry } from '@/data/vocab-types';

test('a late catalog noun in plural is retained before the 20-word limit even after many function words', () => {
  const words: VocabEntry[] = Array.from({ length: 21 }, (_, index) => ({
    id: `f${index}`, term: `f${index}`, language: 'en', romanization: `f${index}`, german: `Funktion ${index}`,
    partOfSpeech: 'particle', register: 'neutral', isConcrete: false, sourceVerified: false, syllables: [], generatedAt: 1,
  }));
  const apple: VocabEntry = { ...words[0], id: 'apple', term: 'apple', german: 'Apfel', partOfSpeech: 'noun', isConcrete: true, generatedAt: 2 };
  words.push(apple);
  const market = { ...scene('market', 'market', 'A1'), direction: 'de_to_en' as const,
    scriptTurns: [{ speaker: 'learner' as const, thai: `${words.slice(0, 21).map(word => word.term).join(' ')} apples`, roman: '', german: '' }] };
  const chapter = chaptersForDirection('de_to_en', [market], words)[0];
  expect(chapter.vocabulary).toHaveLength(20);
  expect(chapter.vocabulary[0]).toEqual(apple);
});

function scene(id: string, topic: ConversationSituation['topic'], level: ConversationSituation['level']): ConversationSituation {
  return {
    id, topic, level, direction: 'de_to_th', title: id, setting: '',
    scriptTurns: [{ speaker: 'learner', thai: 'ผมชอบกาแฟ', roman: '', german: 'Ich mag Kaffee.' }],
    corrections: [], generatedAt: 1, modelUsed: 'test',
  };
}

test('Kapitel nutzen nur Dialogwörter und füllen nicht mit fremdem Wortschatz auf', () => {
  const chapters = chaptersForDirection('de_to_th', [
    scene('restaurant-A2', 'restaurant', 'A2'),
    scene('market-A1', 'market', 'A1'),
    scene('greeting-A1', 'greeting', 'A1'),
    { ...scene('other', 'greeting', 'A1'), direction: 'de_to_en' },
  ], VOCABULARY_TH);

  expect(chapters.map((chapter) => chapter.id)).toEqual(['greeting-A1', 'market-A1', 'restaurant-A2']);
  expect(chapters.every((chapter) => chapter.vocabulary.length > 0 && chapter.vocabulary.length <= 20)).toBe(true);
  expect(chapters.every((chapter) => new Set(chapter.vocabulary.map((word) => word.id)).size === chapter.vocabulary.length)).toBe(true);
  expect(chapters.every(chapter => chapter.vocabulary.every(word => chapter.situation.scriptTurns[0].thai.includes(word.term)))).toBe(true);
  expect(chapters[0].vocabulary.map((word) => word.id)).toEqual(chapters[1].vocabulary.map((word) => word.id));
});

test('Kapitel aus dem Wortschatz üben genau ihre gespeicherten Zielwörter und folgen deren Häufigkeit', () => {
  const words: VocabEntry[] = Array.from({ length: 30 }, (_, index) => ({
    id: `w${index}`, term: `w${index}`, language: 'en', romanization: `w${index}`, german: `Wort ${index}`,
    partOfSpeech: 'noun', register: 'neutral', isConcrete: false, sourceVerified: false, syllables: [], generatedAt: index,
  }));
  const en = (id: string, topic: ConversationSituation['topic'], level: ConversationSituation['level']) =>
    ({ ...scene(id, topic, level), direction: 'de_to_en' as const,
      scriptTurns: [{ speaker: 'learner' as const, thai: 'w0 w1 w2', roman: '', german: '' }] });
  const spaet = { ...en('greeting-A1-spaet', 'greeting', 'A1'), vocabIds: ['w25', 'w24', 'unbekannt'] };
  const frueh = { ...en('travel-A1-frueh', 'travel', 'A1'), vocabIds: Array.from({ length: 25 }, (_, index) => `w${index}`) };
  const alt = en('market-A1-alt', 'market', 'A1');
  const zweite = { ...en('home-A2', 'home', 'A2'), vocabIds: ['w0'] };
  const chapters = chaptersForDirection('de_to_en', [zweite, alt, spaet, frueh], words);

  // Stufe zuerst, darin Wortschatz-Dialoge nach ihrem häufigsten Wort, ältere danach.
  expect(chapters.map((chapter) => chapter.id)).toEqual(['travel-A1-frueh', 'greeting-A1-spaet', 'market-A1-alt', 'home-A2']);
  // Gespeicherte Reihenfolge, höchstens 20, unbekannte IDs fallen weg.
  expect(chapters[0].vocabulary.map((word) => word.id)).toEqual(Array.from({ length: 20 }, (_, index) => `w${index}`));
  expect(chapters[1].vocabulary.map((word) => word.id)).toEqual(['w25', 'w24']);
  // Ohne vocabIds wie bisher per Textabgleich.
  expect(chapters[2].vocabulary.map((word) => word.id)).toEqual(['w0', 'w1', 'w2']);
});

test('Kapitelabschluss bleibt pro Lernrichtung und Dialog lokal gespeichert', async () => {
  const store = new MemoryDataStore();
  await store.init();
  const chapters = chaptersForDirection('de_to_th', [scene('greeting-A1', 'greeting', 'A1')], VOCABULARY_TH);
  expect(await finishedChapterIds('de_to_th', chapters, store)).toEqual([]);
  await finishChapter('de_to_th', chapters[0].id, store);
  expect(await finishedChapterIds('de_to_th', chapters, store)).toEqual([chapters[0].id]);
  expect(await finishedChapterIds('th_to_de', chapters, store)).toEqual([]);
});

test('merkt geübte Kapitelschritte je Richtung und Kapitel, ohne Dubletten', async () => {
  const store = new MemoryDataStore();
  await store.init();
  expect(await practisedSteps('de_to_th', 'market-A1', store)).toEqual([]);
  await markStepPractised('de_to_th', 'market-A1', 'cards', store);
  await markStepPractised('de_to_th', 'market-A1', 'cards', store);
  expect(await markStepPractised('de_to_th', 'market-A1', 'writing', store)).toEqual(['cards', 'writing']);
  expect(await practisedSteps('de_to_th', 'greeting-A1', store)).toEqual([]);
  expect(await practisedSteps('th_to_de', 'market-A1', store)).toEqual([]);
});

test('verliert bei parallelem markStepPractised keine Schritte (L-11)', async () => {
  const store = new MemoryDataStore();
  await store.init();
  const baseGet = store.get.bind(store);
  store.get = async <T,>(collection: Parameters<typeof baseGet>[0], key: string): Promise<T | null> => {
    const value = await baseGet<T>(collection, key);
    await new Promise((resolve) => setTimeout(resolve, 10));
    return value;
  };
  await Promise.all([
    markStepPractised('de_to_th', 'market-A1', 'cards', store),
    markStepPractised('de_to_th', 'market-A1', 'writing', store),
    markStepPractised('de_to_th', 'market-A1', 'sentenceListening', store),
  ]);
  const saved = await practisedSteps('de_to_th', 'market-A1', store);
  expect(saved.sort()).toEqual(['cards', 'sentenceListening', 'writing']);
});

test('unterscheidet Einstieg und Aufbau innerhalb einer sichtbaren Stufe', () => {
  expect(levelPartKey('A1')).toBe('level.partOne');
  expect(levelPartKey('A2')).toBe('level.partTwo');
  expect(levelPartKey('B1')).toBe('level.partOne');
  expect(levelPartKey('C2')).toBe('level.partTwo');
});

test('wählt für Schritt 1 die Übung zur Regel der Szene (Nutzertest 17.10.2026)', () => {
  const mit = (...issues: string[]) => ({ ...scene('x', 'market', 'A1'), corrections: issues.map((issue) => ({ issue, explanation: 'fallender Ton, Artikel' })) });
  const thai = ['polite', 'zaehlerwort', 'toneRule', 'konsonantenklasse'];
  expect(chapterGrammarDrill(mit('Höflichkeitspartikel (ครับ / ค่ะ / คะ)', 'Satzstellung bei Mengenangaben (Zählwörter)'), thai)).toBe('zaehlerwort');
  expect(chapterGrammarDrill(mit('Verwechslung von ไกล (glai) und ใกล้ (glâi)'), thai)).toBe('toneRule');
  // „Höflichkeitspartikel“ ist kein Artikel; die Erklärungen zählen nicht.
  expect(chapterGrammarDrill(mit('Vergessen der Höflichkeitspartikel (ครับ / ค่ะ)'), [...thai, 'article'])).toBe('polite');
  expect(chapterGrammarDrill(mit('„Ich bin gestern einziehen“ statt „eingezogen“'), ['article', 'irregularPast'])).toBeUndefined();
  expect(chapterGrammarDrill(mit('„Ich bin gestern einziehen“ statt „eingezogen“'), ['article', 'verbForms', 'irregularPast'])).toBe('verbForms');
  expect(chapterGrammarDrill(mit('Perfekt mit „vergessen“'), ['article', 'verbForms', 'irregularPast'])).toBe('verbForms');
  expect(chapterGrammarDrill(mit('Past Participle / dritte Form'), ['irregularPast', 'partizip'])).toBe('partizip');
  expect(chapterGrammarDrill(mit('Unregelmäßige Verben in der Vergangenheit'), ['irregularPast', 'partizip'])).toBe('irregularPast');
  expect(chapterGrammarDrill(mit('Präsens-Endungen (-ar, -er, -ir)'), ['serEstar', 'praesensEndung'])).toBe('praesensEndung');
  expect(chapterGrammarDrill(mit('Teilungsartikel „du, de la“'), ['genre'])).toBe('genre');
  expect(chapterGrammarDrill(mit('Das Genus wie im Deutschen raten'), ['genero'])).toBe('genero');
  expect(chapterGrammarDrill(mit('Possessiv mit Artikel'), ['articolo'])).toBe('articolo');
  expect(chapterGrammarDrill(mit('Zählwort zwischen Zahl und Nomen'), ['liangci'])).toBe('liangci');
  expect(chapterGrammarDrill(mit('Bananen mit «本» zählen'), ['josushi'])).toBe('josushi');
  expect(chapterGrammarDrill(mit('Falscher Artikel oder Kasus bei „zwei Kilo Äpfel“'), ['article', 'irregularPast'])).toBe('article');
  // Nicht verfügbare Übungen werden übersprungen; ohne Treffer entscheidet der Aufrufer.
  expect(chapterGrammarDrill(mit('Satzstellung bei Mengenangaben'), ['article'])).toBeUndefined();
});
