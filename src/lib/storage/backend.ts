import * as SQLite from 'expo-sqlite';

import { CollectionName, DataStore } from './types';

/**
 * Natives Backend (iOS/Android): eine einzige SQLite-Tabelle als
 * Dokumentspeicher.
 *
 * Metro wählt für Web stattdessen `backend.web.ts` — der Web-Pfad von
 * `expo-sqlite` braucht SharedArrayBuffer und damit Cross-Origin-Isolation,
 * die weder der Dev-Server noch ein statischer Export liefert (AE-3).
 */

const DB_NAME = 'thai-lernbegleiter.db';

class SQLiteDataStore implements DataStore {
  private db: SQLite.SQLiteDatabase | null = null;
  /**
   * Gemeinsame Serialisierungskette für alle öffentlichen Operationen:
   * expo-sqlite sperrt bei `withTransactionAsync` nicht exklusiv — ohne Kette
   * könnten parallele Abfragen (z. B. `putMany` neben `rateCard` oder
   * `applyBackupToStore`) in eine laufende Transaktion hineingeraten.
   */
  private chain: Promise<unknown> = Promise.resolve();

  async init(): Promise<void> {
    if (this.db) return;
    const db = await SQLite.openDatabaseAsync(DB_NAME);
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS documents (
        collection TEXT NOT NULL,
        id         TEXT NOT NULL,
        value      TEXT NOT NULL,
        PRIMARY KEY (collection, id)
      );
    `);
    this.db = db;
  }

  private requireDb(): SQLite.SQLiteDatabase {
    if (!this.db) {
      throw new Error('DataStore.init() muss vor dem ersten Zugriff aufgerufen werden.');
    }
    return this.db;
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.chain.then(operation, operation);
    this.chain = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  /**
   * Führt die Arbeit in EINER SQLite-Transaktion: Commit, wenn sie durchläuft,
   * Rollback, wenn sie wirft. Nicht Teil des `DataStore`-Interface, sondern
   * eine optionale Fähigkeit — `transact` in `./index` nimmt sie, wo sie da
   * ist, und serialisiert sonst selbst.
   *
   * Alle Zugriffe innerhalb von `work` müssen über das übergebene `tx` laufen,
   * nicht über den äußeren Store (der wartet auf `chain`). Nach dem Ende der
   * Transaktion wirft jeder weitere Zugriff auf `tx`.
   */
  async withTransactionAsync<T>(work: (tx: DataStore) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      const db = this.requireDb();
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
          return this.getRaw<V>(db, collection, id);
        },
        getAll: async <V>(collection: CollectionName) => {
          assertActive();
          return this.getAllRaw<V>(db, collection);
        },
        getEntries: async <V>(collection: CollectionName) => {
          assertActive();
          return this.getEntriesRaw<V>(db, collection);
        },
        put: async <V>(collection: CollectionName, id: string, value: V) => {
          assertActive();
          return this.putRaw(db, collection, id, value);
        },
        putMany: async <V>(collection: CollectionName, entries: { id: string; value: V }[]) => {
          assertActive();
          return this.putManyRaw(db, collection, entries);
        },
        remove: async (collection: CollectionName, id: string) => {
          assertActive();
          return this.removeRaw(db, collection, id);
        },
        clear: async (collection: CollectionName) => {
          assertActive();
          return this.clearRaw(db, collection);
        },
      };
      let result: T | undefined;
      try {
        await db.withTransactionAsync(async () => {
          try {
            result = await work(txStore);
          } finally {
            active = false;
          }
        });
      } finally {
        active = false;
      }
      return result as T;
    });
  }

  private async getRaw<T>(
    db: SQLite.SQLiteDatabase,
    collection: CollectionName,
    id: string
  ): Promise<T | null> {
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM documents WHERE collection = ? AND id = ?',
      [collection, id]
    );
    return row ? (JSON.parse(row.value) as T) : null;
  }

  private async getAllRaw<T>(db: SQLite.SQLiteDatabase, collection: CollectionName): Promise<T[]> {
    const rows = await db.getAllAsync<{ value: string }>(
      'SELECT value FROM documents WHERE collection = ?',
      [collection]
    );
    return rows.map((row) => JSON.parse(row.value) as T);
  }

  private async getEntriesRaw<T>(
    db: SQLite.SQLiteDatabase,
    collection: CollectionName
  ): Promise<{ id: string; value: T }[]> {
    const rows = await db.getAllAsync<{ id: string; value: string }>(
      'SELECT id, value FROM documents WHERE collection = ?',
      [collection]
    );
    return rows.map((row) => ({ id: row.id, value: JSON.parse(row.value) as T }));
  }

  private async putRaw<T>(
    db: SQLite.SQLiteDatabase,
    collection: CollectionName,
    id: string,
    value: T
  ): Promise<void> {
    await db.runAsync(
      'INSERT OR REPLACE INTO documents (collection, id, value) VALUES (?, ?, ?)',
      [collection, id, JSON.stringify(value)]
    );
  }

  private async putManyRaw<T>(
    db: SQLite.SQLiteDatabase,
    collection: CollectionName,
    entries: { id: string; value: T }[]
  ): Promise<void> {
    if (entries.length === 0) return;
    const statement = await db.prepareAsync(
      'INSERT OR REPLACE INTO documents (collection, id, value) VALUES (?, ?, ?)'
    );
    try {
      for (const entry of entries) {
        await statement.executeAsync([collection, entry.id, JSON.stringify(entry.value)]);
      }
    } finally {
      await statement.finalizeAsync();
    }
  }

  private async removeRaw(
    db: SQLite.SQLiteDatabase,
    collection: CollectionName,
    id: string
  ): Promise<void> {
    await db.runAsync('DELETE FROM documents WHERE collection = ? AND id = ?', [collection, id]);
  }

  private async clearRaw(db: SQLite.SQLiteDatabase, collection: CollectionName): Promise<void> {
    await db.runAsync('DELETE FROM documents WHERE collection = ?', [collection]);
  }

  async get<T>(collection: CollectionName, id: string): Promise<T | null> {
    return this.enqueue(() => this.getRaw<T>(this.requireDb(), collection, id));
  }

  async getAll<T>(collection: CollectionName): Promise<T[]> {
    return this.enqueue(() => this.getAllRaw<T>(this.requireDb(), collection));
  }

  async getEntries<T>(collection: CollectionName): Promise<{ id: string; value: T }[]> {
    return this.enqueue(() => this.getEntriesRaw<T>(this.requireDb(), collection));
  }

  async put<T>(collection: CollectionName, id: string, value: T): Promise<void> {
    return this.enqueue(() => this.putRaw(this.requireDb(), collection, id, value));
  }

  async putMany<T>(
    collection: CollectionName,
    entries: { id: string; value: T }[]
  ): Promise<void> {
    if (entries.length === 0) return;
    return this.enqueue(async () => {
      const db = this.requireDb();
      // Eine Transaktion statt N einzelner Schreibvorgänge — beim Einspielen des
      // Vokabel-Grundstocks (Phase 2) macht das den Unterschied.
      await db.withTransactionAsync(async () => {
        await this.putManyRaw(db, collection, entries);
      });
    });
  }

  async remove(collection: CollectionName, id: string): Promise<void> {
    return this.enqueue(() => this.removeRaw(this.requireDb(), collection, id));
  }

  async clear(collection: CollectionName): Promise<void> {
    return this.enqueue(() => this.clearRaw(this.requireDb(), collection));
  }
}

export function createDataStore(): DataStore {
  return new SQLiteDataStore();
}

export const BACKEND_NAME = 'expo-sqlite';
