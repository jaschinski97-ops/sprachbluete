import { BlobStore, BlobStoreConfig } from './types';

/**
 * Web-Backend: IndexedDB, eine Datenbank je Ablage.
 *
 * WARUM NICHT DER VORHANDENE DOKUMENTSPEICHER (AE-14, kurz):
 * Dessen Web-Backend schreibt über `@react-native-async-storage/async-storage`,
 * und dessen Web-Umsetzung ist `window.localStorage` — im installierten Paket
 * nachgesehen. localStorage hat je Herkunft rund 5 MB, und zwar für **alle**
 * Sammlungen zusammen. Ein paar Dutzend Bilder sprengen das; Hörclips
 * (Phase 11) erst recht — ein einziger Satz als 24-kHz-PCM wiegt so viel wie
 * zwei Bilder.
 *
 * IndexedDB hat dagegen keine feste Kleinstgrenze (Browser vergeben Anteile
 * des freien Plattenplatzes), speichert asynchron und wird nicht bei jedem
 * Schreibvorgang komplett neu serialisiert.
 *
 * Abgelegt wird der **Base64-String**, nicht ein `Blob`: `<Image>` und
 * `<audio>` nehmen eine `data:`-URL direkt entgegen; ein Objekt-URL müsste
 * wieder freigegeben werden, und ein vergessenes `revokeObjectURL` hält die
 * Daten für die ganze Sitzung im Speicher.
 */

const STORE_NAME = 'blobs';
const DB_VERSION = 1;

class IndexedDbBlobStore implements BlobStore {
  private db: IDBDatabase | null = null;
  private openPromise: Promise<IDBDatabase> | null = null;
  private initialized = false;
  private readonly dbName: string;

  constructor(private readonly config: BlobStoreConfig) {
    // `thai-lernbegleiter-images` heisst so seit Phase 5 - der Name ist Teil
    // der gespeicherten Daten und darf sich nicht aendern.
    this.dbName = `thai-lernbegleiter-${config.name}`;
  }

  private async ensureDb(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    if (this.openPromise) return this.openPromise;
    if (typeof indexedDB === 'undefined') {
      // Kein IndexedDB (etwa in einer Testumgebung): der Aufrufer fällt auf
      // den Speicher im Arbeitsspeicher zurück.
      throw new Error('IndexedDB steht in dieser Umgebung nicht zur Verfügung.');
    }

    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.dbName, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          if (this.db === db) this.db = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error ?? new Error('IndexedDB-Fehler'));
    });
    this.openPromise = opening;
    try {
      this.db = await opening;
      return this.db;
    } finally {
      if (this.openPromise === opening) this.openPromise = null;
    }
  }

  async init(): Promise<void> {
    await this.ensureDb();
    this.initialized = true;
  }

  private async run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    if (!this.initialized) {
      throw new Error('BlobStore.init() muss vor dem ersten Zugriff aufgerufen werden.');
    }
    const db = await this.ensureDb();
    const transaction = db.transaction(STORE_NAME, mode);
    let requestError: DOMException | Error | null = null;
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? requestError ?? new Error('IndexedDB-Transaktion abgebrochen'));
      transaction.onerror = () => reject(transaction.error ?? requestError ?? new Error('IndexedDB-Fehler'));
    });
    let request: IDBRequest<T>;
    try {
      request = action(transaction.objectStore(STORE_NAME));
      request.onerror = () => {
        requestError = request.error;
      };
    } catch (error) {
      transaction.abort();
      await done.catch(() => {});
      throw error;
    }
    await done;
    return request.result;
  }

  async has(key: string): Promise<boolean> {
    const count = await this.run('readonly', (store) => store.count(key));
    return count > 0;
  }

  async put(key: string, base64: string): Promise<void> {
    await this.run('readwrite', (store) => store.put(base64, key));
  }

  async uri(key: string): Promise<string | null> {
    const base64 = await this.run<string | undefined>('readonly', (store) => store.get(key));
    if (typeof base64 !== 'string') return null;
    return `data:${this.config.mimeOf(key)};base64,${base64}`;
  }

  async remove(key: string): Promise<void> {
    await this.run('readwrite', (store) => store.delete(key));
  }

  async clear(): Promise<void> {
    await this.run('readwrite', (store) => store.clear());
  }
}

export function createBlobStore(config: BlobStoreConfig): BlobStore {
  return new IndexedDbBlobStore(config);
}

export const BLOB_BACKEND_NAME = 'indexeddb';
