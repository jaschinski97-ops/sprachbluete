import { createDocumentPersistence, type DocumentPersistence } from './document-persistence.web';

import { CollectionName, DataStore } from './types';

/**
 * Web-Backend: eine Sammlung = ein JSON-Blob in IndexedDB.
 * Bestehende localStorage-Daten werden beim Start mit Sicherung übernommen.
 *
 * Grund für den eigenen Web-Pfad statt `expo-sqlite`: dessen Web-Pfad legt
 * SharedArrayBuffer an und synchronisiert über Atomics, was
 * Cross-Origin-Isolation (COOP/COEP) voraussetzt. Weder `expo start --web`
 * noch ein statischer Export auf fremdem Hosting liefert diese Header — siehe
 * AE-3 in PROGRESS.md.
 *
 * Die Sammlung wird beim ersten Zugriff in eine Map geladen und danach im
 * Speicher gehalten; Schreibvorgänge aktualisieren Map und Blob gemeinsam.
 * IndexedDB vermeidet die gemeinsame kleine localStorage-Quote für
 * Lernfortschritt und frühere Studio-Metadaten.
 */

const KEY_PREFIX = 'thai-lernbegleiter:';

function storageKey(collection: CollectionName): string {
  return `${KEY_PREFIX}${collection}`;
}

/**
 * Der Cache hält ausgepackte Objekte. Ohne Kopie beim Lesen und Schreiben
 * würden Aufrufer eine Referenz auf den Cache-Inhalt bekommen und könnten ihn
 * unbemerkt verändern — der SQLite- und der Memory-Store geben dagegen immer
 * frisch geparste Objekte zurück. Die Kopie hält alle drei Backends bei
 * gleichem Verhalten.
 */
function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

class WebDataStore implements DataStore {
  constructor(private readonly persistence: DocumentPersistence = createDocumentPersistence()) {}
  private cache = new Map<CollectionName, Map<string, unknown>>();

  /**
   * JEDE Operation läuft durch dieselbe Kette: Zwei parallele Erstzugriffe
   * auf eine Sammlung erzeugten sonst je einen Bucket, und der zweite
   * überschrieb den Cache des ersten — samt der Einträge, die der erste
   * bereits hineingeschrieben hatte. Ebenso unserialisiert set→flush: der
   * letzte Flush gewann und warf die Einträge der anderen Schreibvorgänge weg.
   *
   * Bewusst EINE Kette für den ganzen Store statt einer je Sammlung: eine
   * Transaktion umfasst mehrere Sammlungen und müsste sonst mehrere Ketten
   * in fester Reihenfolge nehmen — Sperrreihenfolge ist genau die Art
   * Komplexität, die Deadlocks schreibt, und bei den Datenmengen dieser App
   * ist der Gewinn paralleler Zugriffe auf verschiedene Sammlungen null.
   */
  private chain: Promise<unknown> = Promise.resolve();

  async init(): Promise<void> {
    await this.persistence.init();
  }

  /**
   * Transaktionale Schreibvorgänge für Aufrufer, die mehrere Dokumente
   * ATOMAR brauchen (siehe `transact` in `./index`): Schreibvorgänge über das
   * übergebene `tx` landen erst im Cache und werden gemeinsam geflusht; wirft
   * die Arbeit, wird der Cache auf den Zustand davor zurückgerollt und nichts
   * gelangt in die Persistenz. Zugriffe auf den äußeren Store warten auf die
   * Kette und treten nie in eine fremde Transaktion ein. Im Browser schreibt
   * eine IndexedDB-Transaktion alle geänderten Sammlungen atomar; erst
   * oncomplete bestätigt den Erfolg.
   */
  async withTransactionAsync<T>(work: (tx: DataStore) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      const txState = {
        snapshots: new Map<CollectionName, Map<string, unknown> | null>(),
        dirty: new Set<CollectionName>(),
      };
      let active = true;
      const assertActive = () => {
        if (!active) {
          throw new Error('Transaktions-Handle ist bereits abgeschlossen.');
        }
      };
      const txStore: DataStore = {
        init: async () => {
          assertActive();
        },
        get: async <V>(collection: CollectionName, id: string) => {
          assertActive();
          return this.getRaw<V>(collection, id);
        },
        getAll: async <V>(collection: CollectionName) => {
          assertActive();
          return this.getAllRaw<V>(collection);
        },
        getEntries: async <V>(collection: CollectionName) => {
          assertActive();
          return this.getEntriesRaw<V>(collection);
        },
        put: async <V>(collection: CollectionName, id: string, value: V) => {
          assertActive();
          await this.mutateRaw(
            collection,
            (bucket) => {
              bucket.set(id, copy(value));
            },
            txState
          );
        },
        putMany: async <V>(collection: CollectionName, entries: { id: string; value: V }[]) => {
          assertActive();
          if (entries.length === 0) return;
          await this.mutateRaw(
            collection,
            (bucket) => {
              for (const entry of entries) {
                bucket.set(entry.id, copy(entry.value));
              }
            },
            txState
          );
        },
        remove: async (collection: CollectionName, id: string) => {
          assertActive();
          await this.mutateRaw(
            collection,
            (bucket) => {
              bucket.delete(id);
            },
            txState
          );
        },
        clear: async (collection: CollectionName) => {
          assertActive();
          await this.mutateRaw(
            collection,
            (bucket) => {
              bucket.clear();
            },
            txState
          );
        },
      };
      try {
        let result: T;
        try {
          result = await work(txStore);
        } finally {
          active = false;
        }
        const entries: [string, string][] = [];
        for (const collection of txState.dirty) {
          const bucket = this.cache.get(collection);
          if (bucket) entries.push([storageKey(collection), JSON.stringify(Object.fromEntries(bucket))]);
        }
        if (entries.length) await this.persistence.set(entries);
        return result;
      } catch (error) {
        for (const [collection, snapshot] of txState.snapshots) {
          if (snapshot) this.cache.set(collection, snapshot);
          else this.cache.delete(collection);
        }
        throw error;
      } finally {
        active = false;
      }
    });
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.chain.then(operation, operation);
    this.chain = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  private async loadNow(collection: CollectionName): Promise<Map<string, unknown>> {
    const cached = this.cache.get(collection);
    if (cached) return cached;

    let parsed: Record<string, unknown> = {};
    const raw = await this.persistence.get(storageKey(collection));
    try {
      if (raw) parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      // Beschädigter oder nicht lesbarer Blob: lieber leer starten als die App
      // blockieren. Der Lernfortschritt dieser Sammlung ist dann verloren,
      // alles andere läuft weiter.
      parsed = {};
    }

    const bucket = new Map<string, unknown>(Object.entries(parsed));
    this.cache.set(collection, bucket);
    return bucket;
  }

  private async flushNow(collection: CollectionName, bucket: Map<string, unknown>): Promise<void> {
    await this.persistence.set([[storageKey(collection), JSON.stringify(Object.fromEntries(bucket))]]);
  }

  private async mutateRaw(
    collection: CollectionName,
    change: (bucket: Map<string, unknown>) => void,
    txState?: {
      snapshots: Map<CollectionName, Map<string, unknown> | null>;
      dirty: Set<CollectionName>;
    }
  ): Promise<void> {
    const bucket = await this.loadNow(collection);
    if (txState) {
      if (!txState.snapshots.has(collection)) {
        txState.snapshots.set(collection, new Map(bucket));
      }
      txState.dirty.add(collection);
      change(bucket);
      return;
    }
    const snapshot = new Map(bucket);
    change(bucket);
    try {
      await this.flushNow(collection, bucket);
    } catch (error) {
      this.cache.set(collection, snapshot);
      throw error;
    }
  }

  private async getRaw<T>(collection: CollectionName, id: string): Promise<T | null> {
    const bucket = await this.loadNow(collection);
    return bucket.has(id) ? copy(bucket.get(id) as T) : null;
  }

  private async getAllRaw<T>(collection: CollectionName): Promise<T[]> {
    const bucket = await this.loadNow(collection);
    return [...bucket.values()].map((value) => copy(value)) as T[];
  }

  private async getEntriesRaw<T>(collection: CollectionName): Promise<{ id: string; value: T }[]> {
    const bucket = await this.loadNow(collection);
    return [...bucket.entries()].map(([id, value]) => ({ id, value: copy(value) as T }));
  }

  async get<T>(collection: CollectionName, id: string): Promise<T | null> {
    return this.enqueue(() => this.getRaw<T>(collection, id));
  }

  async getAll<T>(collection: CollectionName): Promise<T[]> {
    return this.enqueue(() => this.getAllRaw<T>(collection));
  }

  async getEntries<T>(collection: CollectionName): Promise<{ id: string; value: T }[]> {
    return this.enqueue(() => this.getEntriesRaw<T>(collection));
  }

  async put<T>(collection: CollectionName, id: string, value: T): Promise<void> {
    return this.enqueue(() =>
      this.mutateRaw(collection, (bucket) => {
        bucket.set(id, copy(value));
      })
    );
  }

  async putMany<T>(
    collection: CollectionName,
    entries: { id: string; value: T }[]
  ): Promise<void> {
    if (entries.length === 0) return;
    return this.enqueue(() =>
      this.mutateRaw(collection, (bucket) => {
        for (const entry of entries) {
          bucket.set(entry.id, copy(entry.value));
        }
      })
    );
  }

  async remove(collection: CollectionName, id: string): Promise<void> {
    return this.enqueue(() =>
      this.mutateRaw(collection, (bucket) => {
        bucket.delete(id);
      })
    );
  }

  async clear(collection: CollectionName): Promise<void> {
    return this.enqueue(() =>
      this.mutateRaw(collection, (bucket) => {
        bucket.clear();
      })
    );
  }
}

export function createDataStore(persistence?: DocumentPersistence): DataStore {
  return new WebDataStore(persistence);
}

export const BACKEND_NAME = 'indexeddb';
