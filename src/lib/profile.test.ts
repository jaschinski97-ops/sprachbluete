import { loadProfile, setConversationDirection, setLanguage, setReviewSpot, subscribeProfile } from './profile';
import * as storage from './storage';
import { DataStore, MemoryDataStore } from './storage';

async function freshStore(): Promise<DataStore> {
  const store = new MemoryDataStore();
  await store.init();
  return store;
}

describe('Profil-Schreibzugriffe', () => {
  it('überschreiben sich gegenseitig nicht, wenn zwei Reiter schnell hintereinander schreiben', async () => {
    const store = await freshStore();

    // Fire-and-forget wie in den Reitern: Lernen-Reiter merkt seinen Stand,
    // Gespräch-Reiter seine Richtung — ohne Serialisierung läse jeder den
    // (noch leeren) Stand und der letzte Write wirfe die Änderung des
    // ersten ersatzlos weg.
    await Promise.all([
      setReviewSpot({ direction: 'de_to_th', mode: 'cards' }, store),
      setConversationDirection('th_to_de', store),
    ]);

    const profile = await loadProfile(store);
    expect(profile.review).toEqual({ direction: 'de_to_th', mode: 'cards' });
    expect(profile.conversation).toBe('th_to_de');
  });

  it('nimmt auch drei Schreibzugriffe verschiedener Felder vollständig mit', async () => {
    const store = await freshStore();
    await setLanguage('en', store);

    await Promise.all([
      setReviewSpot({ direction: 'de_to_en', mode: 'tone' }, store),
      // Seit dem Sprach-Umbau merkt sich das Profil JEDE Lernrichtung der
      // Profilsprache — auch die einer anderen Oberfläche.
      setReviewSpot({ direction: 'th_to_en', mode: 'cards' }, store),
      setConversationDirection('en_to_de', store),
    ]);

    const profile = await loadProfile(store);
    // Beim gemerkten Stand gewinnt der letzte Schreibzugriff — aber die
    // Richtung des Gespräch-Reiters überlebt ihn.
    expect(profile.review).toEqual({ direction: 'th_to_en', mode: 'cards' });
    expect(profile.conversation).toBe('en_to_de');
  });

  it('synchronisiert language bei setReviewSpot und benachrichtigt subscribeProfile im Standard-Store', async () => {
    const store = await freshStore();
    await setLanguage('en', store);
    await setReviewSpot({ direction: 'de_to_fr', mode: 'path' }, store);
    const synced = await loadProfile(store);
    expect(synced.language).toBe('fr');
    expect(synced.review).toEqual({ direction: 'de_to_fr', mode: 'path' });

    const defaultStore = await freshStore();
    const getStoreSpy = jest.spyOn(storage, 'getStore').mockResolvedValue(defaultStore);
    const received: string[] = [];
    const unsubscribe = subscribeProfile((next) => received.push(next.language));
    try {
      await setReviewSpot({ direction: 'de_to_ja', mode: 'path' });
      expect(received).toEqual(['ja']);
      unsubscribe();
      await setReviewSpot({ direction: 'de_to_fr', mode: 'path' });
      expect(received).toEqual(['ja']);
    } finally {
      unsubscribe();
      getStoreSpy.mockRestore();
    }
  });
});
