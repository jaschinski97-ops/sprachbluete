import {
  getReadingAid,
  loadReadingAid,
  normalizeReadingAid,
  resetReadingAidForTests,
  saveReadingAid,
  subscribeReadingAid,
} from '@/lib/reading-aid';
import { MemoryDataStore } from '@/lib/storage';

describe('Lesehilfe (lib/reading-aid)', () => {
  afterEach(() => resetReadingAidForTests());

  it('ist ohne Speicherstand eingeschaltet', async () => {
    const store = new MemoryDataStore();
    await expect(loadReadingAid(store)).resolves.toBe(true);
    expect(getReadingAid()).toBe(true);
  });

  it('speichert die Wahl und liest sie beim nächsten Start wieder', async () => {
    const store = new MemoryDataStore();
    await saveReadingAid(false, store);
    expect(getReadingAid()).toBe(false);
    expect(await store.get('meta', 'reading-aid')).toBe(false);

    resetReadingAidForTests();
    await expect(loadReadingAid(store)).resolves.toBe(false);
    expect(getReadingAid()).toBe(false);
  });

  it('meldet jeden Wechsel an die Hörer, gleiche Werte nicht doppelt', async () => {
    const store = new MemoryDataStore();
    const hoerer = jest.fn();
    const abmelden = subscribeReadingAid(hoerer);
    await saveReadingAid(false, store);
    await saveReadingAid(false, store);
    await saveReadingAid(true, store);
    abmelden();
    await saveReadingAid(false, store);
    expect(hoerer).toHaveBeenCalledTimes(2);
  });

  it('fällt bei unbekannten Werten auf true zurück', () => {
    expect(normalizeReadingAid(true)).toBe(true);
    expect(normalizeReadingAid(false)).toBe(false);
    expect(normalizeReadingAid(undefined)).toBe(true);
    expect(normalizeReadingAid(null)).toBe(true);
    expect(normalizeReadingAid('off')).toBe(true);
    expect(normalizeReadingAid(0)).toBe(true);
  });
});
