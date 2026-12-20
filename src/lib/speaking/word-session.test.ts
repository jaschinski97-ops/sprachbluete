import { FIXTURE_CATALOG } from '@/test-fixtures/fixture-catalog';
import { setCurrentCatalog } from '../content/catalog-state';
import { MemoryDataStore } from '../storage';

import { buildWordSpeakingSession, WORD_SPEAKING_SIZE } from './word-session';

const T0 = Date.UTC(2026, 8, 1, 10);

describe('Wort-Nachsprechen (en/es)', () => {
  it('stellt eine Runde aus dem Bestand der Richtung', async () => {
    const store = new MemoryDataStore();
    await store.init();
    const session = await buildWordSpeakingSession({ direction: 'de_to_es', store, now: T0 });
    expect(session.available).toBeGreaterThan(0);
    expect(session.tasks.length).toBe(Math.min(WORD_SPEAKING_SIZE, session.available));
    for (const task of session.tasks) {
      expect(task.term.length).toBeGreaterThan(0);
      expect(task.meaning.length).toBeGreaterThan(0);
      expect(task.roman).not.toBe(task.term);
    }
  });

  it('I-7: nutzt readingOf (inkl. ja-Kana) und faellt nie doppelt auf term zurueck', async () => {
    const sample = FIXTURE_CATALOG.entries.find((e) => e.kind === 'vocabulary');
    if (!sample || sample.kind !== 'vocabulary') throw new Error('Kein vocabulary-Eintrag im Fixture-Katalog.');
    setCurrentCatalog({
      ...FIXTURE_CATALOG,
      entries: [
        {
          ...sample,
          id: 'ja-test-1',
          document: {
            ...sample.document,
            id: 'ja-test-1',
            language: 'ja',
            term: '食べる',
            kana: 'たべる',
            romanization: 'taberu',
            ipa: '',
          },
        },
        {
          ...sample,
          id: 'ja-test-2',
          document: {
            ...sample.document,
            id: 'ja-test-2',
            language: 'ja',
            term: '水',
            kana: undefined,
            romanization: '',
            ipa: '',
          },
        },
      ],
    });
    try {
      const store = new MemoryDataStore();
      await store.init();
      const session = await buildWordSpeakingSession({ direction: 'de_to_ja', store, now: T0 });
      const byId = new Map(session.tasks.map((t) => [t.id, t]));
      expect(byId.get('ja-test-1')?.roman).toBe('たべる · taberu');
      expect(byId.get('ja-test-2')?.roman).toBe('');
    } finally {
      setCurrentCatalog(FIXTURE_CATALOG);
    }
  });

  it('lässt dieselbe Richtung zweimal dieselbe Runde bauen (deterministischer Seed)', async () => {
    const store = new MemoryDataStore();
    await store.init();
    const a = await buildWordSpeakingSession({ direction: 'de_to_en', store, now: T0, seed: 7 });
    const b = await buildWordSpeakingSession({ direction: 'de_to_en', store, now: T0, seed: 7 });
    expect(a.tasks.map((task) => task.id)).toEqual(b.tasks.map((task) => task.id));
  });
});
