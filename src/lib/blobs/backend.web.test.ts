import { createBlobStore } from './backend.web';

type FakeRequest<T = unknown> = {
  result: T;
  error: Error | null;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
};

type FakeTransaction = {
  error: Error | null;
  oncomplete: (() => void) | null;
  onabort: (() => void) | null;
  onerror: (() => void) | null;
  abort: jest.Mock;
  objectStore: () => Record<string, jest.Mock>;
};

type FakeDb = {
  objectStoreNames: { contains: () => boolean };
  createObjectStore: jest.Mock;
  onversionchange: (() => void) | null;
  close: jest.Mock;
  transaction: jest.Mock;
};

function makeFakeIndexedDb() {
  const data = new Map<string, string>();
  const dbs: FakeDb[] = [];
  const lastTx: { current: FakeTransaction | null; lastReq: FakeRequest | null } = { current: null, lastReq: null };
  let autoComplete = true;

  function makeReq<T>(value: T): FakeRequest<T> {
    const req: FakeRequest<T> = { result: value, error: null, onsuccess: null, onerror: null };
    lastTx.lastReq = req;
    return req;
  }

  function makeTx(): FakeTransaction {
    const tx: FakeTransaction = {
      error: null,
      oncomplete: null,
      onabort: null,
      onerror: null,
      abort: jest.fn(() => {
        tx.onabort?.();
      }),
      objectStore: () => ({
        count: jest.fn((key: string) => {
          const req = makeReq(data.has(key) ? 1 : 0);
          queueMicrotask(() => {
            req.onsuccess?.();
            if (autoComplete) tx.oncomplete?.();
          });
          return req;
        }),
        get: jest.fn((key: string) => {
          const req = makeReq(data.get(key));
          queueMicrotask(() => {
            req.onsuccess?.();
            if (autoComplete) tx.oncomplete?.();
          });
          return req;
        }),
        put: jest.fn((value: string, key: string) => {
          const req = makeReq(key);
          queueMicrotask(() => {
            if (autoComplete) {
              data.set(key, value);
              req.onsuccess?.();
              tx.oncomplete?.();
            }
          });
          return req;
        }),
        delete: jest.fn((key: string) => {
          const req = makeReq(undefined);
          queueMicrotask(() => {
            data.delete(key);
            req.onsuccess?.();
            if (autoComplete) tx.oncomplete?.();
          });
          return req;
        }),
        clear: jest.fn(() => {
          const req = makeReq(undefined);
          queueMicrotask(() => {
            data.clear();
            req.onsuccess?.();
            if (autoComplete) tx.oncomplete?.();
          });
          return req;
        }),
      }),
    };
    lastTx.current = tx;
    return tx;
  }

  const factory = {
    open: jest.fn(() => {
      const db: FakeDb = {
        objectStoreNames: { contains: () => true },
        createObjectStore: jest.fn(),
        onversionchange: null,
        close: jest.fn(),
        transaction: jest.fn(() => makeTx()),
      };
      dbs.push(db);
      const req = {
        result: db,
        error: null as Error | null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    }),
  };

  return {
    factory,
    dbs,
    lastTx,
    setAutoComplete(next: boolean) {
      autoComplete = next;
    },
  };
}

describe('IndexedDbBlobStore (P-6)', () => {
  const originalIndexedDb = (globalThis as { indexedDB?: unknown }).indexedDB;

  afterEach(() => {
    if (originalIndexedDb === undefined) delete (globalThis as { indexedDB?: unknown }).indexedDB;
    else (globalThis as { indexedDB?: unknown }).indexedDB = originalIndexedDb;
  });

  test('wartet auf transaction.oncomplete statt request.onsuccess', async () => {
    const fake = makeFakeIndexedDb();
    fake.setAutoComplete(false);
    (globalThis as { indexedDB?: unknown }).indexedDB = fake.factory;
    const store = createBlobStore({ name: 'audio', mimeOf: () => 'audio/mpeg' });
    await store.init();

    let settled = false;
    const writing = store.put('k1', 'YWJj').then(() => { settled = true; });
    await Promise.resolve();
    await Promise.resolve();
    fake.lastTx.lastReq?.onsuccess?.();
    await Promise.resolve();
    expect(settled).toBe(false);

    fake.lastTx.current?.oncomplete?.();
    await writing;
    expect(settled).toBe(true);
  });

  test('lehnt put ab, wenn transaction.onabort nach request.onsuccess feuert', async () => {
    const fake = makeFakeIndexedDb();
    fake.setAutoComplete(false);
    (globalThis as { indexedDB?: unknown }).indexedDB = fake.factory;
    const store = createBlobStore({ name: 'images', mimeOf: () => 'image/webp' });
    await store.init();

    const writing = store.put('k1', 'YWJj');
    await Promise.resolve();
    await Promise.resolve();
    fake.lastTx.lastReq?.onsuccess?.();
    if (fake.lastTx.current) {
      fake.lastTx.current.error = new Error('QuotaExceededError');
      fake.lastTx.current.onabort?.();
    }
    await expect(writing).rejects.toThrow('QuotaExceededError');
  });

  test('öffnet die Datenbank nach onversionchange beim nächsten Zugriff neu', async () => {
    const fake = makeFakeIndexedDb();
    (globalThis as { indexedDB?: unknown }).indexedDB = fake.factory;
    const store = createBlobStore({ name: 'audio', mimeOf: () => 'audio/mpeg' });
    await store.init();
    expect(fake.dbs).toHaveLength(1);

    fake.dbs[0].onversionchange?.();
    expect(fake.dbs[0].close).toHaveBeenCalledTimes(1);

    await store.put('k2', 'MTIz');
    expect(fake.dbs).toHaveLength(2);
    expect(await store.has('k2')).toBe(true);
    expect(await store.uri('k2')).toBe('data:audio/mpeg;base64,MTIz');
    await store.remove('k2');
    expect(await store.has('k2')).toBe(false);
    await store.clear();
  });

  test('wirft vor init()', async () => {
    const fake = makeFakeIndexedDb();
    (globalThis as { indexedDB?: unknown }).indexedDB = fake.factory;
    const store = createBlobStore({ name: 'audio', mimeOf: () => 'audio/mpeg' });
    await expect(store.has('x')).rejects.toThrow('BlobStore.init()');
  });
});
