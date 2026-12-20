import AsyncStorage from '@react-native-async-storage/async-storage';

import { IndexedDocumentPersistence } from './document-persistence.web';

function createFakeIdbFactory() {
  const stores = new Map<string, Map<string, unknown>>([
    ['collections', new Map()],
    ['legacy-backup', new Map()],
  ]);
  const openCalls: { name: string; version: number | undefined }[] = [];
  const databases: {
    db: IDBDatabase;
    closed: boolean;
    triggerVersionChange: () => void;
  }[] = [];
  let failNextOpen = false;
  let currentVersion = 1;

  const makeDatabase = () => {
    const entry = {
      db: null as unknown as IDBDatabase,
      closed: false,
      triggerVersionChange: () => {},
    };
    const db = {
      onversionchange: null as ((event: Event) => void) | null,
      close: () => {
        entry.closed = true;
      },
      createObjectStore: (name: string) => {
        if (!stores.has(name)) stores.set(name, new Map());
        return {} as IDBObjectStore;
      },
      transaction: (_storeNames: string | string[], _mode: IDBTransactionMode) => {
        if (entry.closed) throw new Error('InvalidStateError: database is closing');
        const tx = {
          error: null as DOMException | null,
          oncomplete: null as (() => void) | null,
          onabort: null as (() => void) | null,
          onerror: null as (() => void) | null,
          abort: () => {
            tx.onabort?.();
          },
          objectStore: (name: string) => {
            const map = stores.get(name)!;
            return {
              get: (key: string) => {
                const req = { result: map.get(key), onsuccess: null as (() => void) | null };
                queueMicrotask(() => req.onsuccess?.());
                return req as unknown as IDBRequest;
              },
              put: (value: unknown, key: string) => {
                map.set(key, value);
                return {} as IDBRequest;
              },
            } as unknown as IDBObjectStore;
          },
        };
        queueMicrotask(() => tx.oncomplete?.());
        return tx as unknown as IDBTransaction;
      },
    } as unknown as IDBDatabase;
    entry.db = db;
    entry.triggerVersionChange = () => {
      db.onversionchange?.(new Event('versionchange') as IDBVersionChangeEvent);
    };
    databases.push(entry);
    return db;
  };

  const factory = {
    open: (name: string, version?: number) => {
      openCalls.push({ name, version });
      const request = {
        result: null as unknown as IDBDatabase,
        error: null as DOMException | null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
      };
      setTimeout(() => {
        if (failNextOpen) {
          failNextOpen = false;
          request.error = new Error('blocked') as unknown as DOMException;
          request.onerror?.();
          return;
        }
        if (version !== undefined && version < currentVersion) {
          request.error = new Error('VersionError') as unknown as DOMException;
          request.onerror?.();
          return;
        }
        const db = makeDatabase();
        request.result = db;
        request.onsuccess?.();
      }, 0);
      return request as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return {
    factory,
    openCalls,
    databases,
    setFailNextOpen: (fail: boolean) => {
      failNextOpen = fail;
    },
    bumpVersion: (nextVersion: number) => {
      currentVersion = nextVersion;
    },
  };
}

describe('IndexedDocumentPersistence', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('lehnt get/set vor init() ab', async () => {
    const fake = createFakeIdbFactory();
    const persistence = new IndexedDocumentPersistence(fake.factory);
    await expect(persistence.get('thai-lernbegleiter:cards')).rejects.toThrow(/not initialized/);
    await expect(persistence.set([['thai-lernbegleiter:cards', '{}']])).rejects.toThrow(/not initialized/);
  });

  it('öffnet die Datenbank nach onversionchange automatisch neu — auch nach Versionssprung (P-5)', async () => {
    const fake = createFakeIdbFactory();
    const persistence = new IndexedDocumentPersistence(fake.factory);
    await persistence.init();
    await persistence.set([['thai-lernbegleiter:cards', '{"a":1}']]);

    // Zweiter Tab hebt Schema-Version an -> Tab 1 schließt seine Verbindung.
    fake.bumpVersion(2);
    fake.databases[0].triggerVersionChange();
    expect(fake.databases[0].closed).toBe(true);

    // Parallele Zugriffe teilen sich genau ein Wiederöffnen ohne feste alte Version 1.
    const [readVal] = await Promise.all([
      persistence.get('thai-lernbegleiter:cards'),
      persistence.set([['thai-lernbegleiter:meta', '{"b":2}']]),
    ]);
    expect(readVal).toBe('{"a":1}');
    expect(await persistence.get('thai-lernbegleiter:meta')).toBe('{"b":2}');
    expect(fake.openCalls).toEqual([
      { name: 'thai-lernbegleiter-documents', version: 1 },
      { name: 'thai-lernbegleiter-documents', version: undefined },
    ]);
  });

  it('erholt sich nach fehlgeschlagenem Wiederöffnen ohne gecachtes Fehler-Promise (P-5)', async () => {
    const fake = createFakeIdbFactory();
    const persistence = new IndexedDocumentPersistence(fake.factory);
    await persistence.init();
    await persistence.set([['thai-lernbegleiter:cards', '{"a":1}']]);

    fake.databases[0].triggerVersionChange();
    fake.setFailNextOpen(true);

    await expect(persistence.get('thai-lernbegleiter:cards')).rejects.toThrow('blocked');
    expect(await persistence.get('thai-lernbegleiter:cards')).toBe('{"a":1}');
  });
});
