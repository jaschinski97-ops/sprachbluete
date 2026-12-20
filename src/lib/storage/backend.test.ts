import { applyBackupToStore } from '../backup';
import { createDataStore } from './backend';
import { transact } from './index';

/**
 * Das native SQLite-Backend gegen eine Nachbildung von `expo-sqlite`, die
 * sich bei Transaktionen wie SQLite verhält: Ein zweites `BEGIN` scheitert,
 * `ROLLBACK` ohne offene Transaktion ebenso, und `withTransactionAsync` ist
 * wie im Paket ein schlichtes BEGIN … COMMIT / ROLLBACK.
 *
 * Anlass (17.11.2026): `putMany` öffnete innerhalb von `transact` eine zweite
 * Transaktion — jede Wiederherstellung einer Sicherung scheiterte auf dem
 * iPhone. Die übrigen Speichertests laufen auf Memory- und Web-Store und
 * sahen das nicht.
 */
jest.mock('expo-sqlite', () => {
  const schluessel = (collection: string, id: string) => `${collection}\u0000${id}`;
  class FakeDatabase {
    rows = new Map<string, string>();
    snapshot: Map<string, string> | null = null;

    async execAsync(sql: string) {
      const command = sql.trim();
      if (command === 'BEGIN') {
        if (this.snapshot) throw new Error('cannot start a transaction within a transaction');
        this.snapshot = new Map(this.rows);
      } else if (command === 'COMMIT') {
        if (!this.snapshot) throw new Error('cannot commit - no transaction is active');
        this.snapshot = null;
      } else if (command === 'ROLLBACK') {
        if (!this.snapshot) throw new Error('cannot rollback - no transaction is active');
        this.rows = this.snapshot;
        this.snapshot = null;
      }
    }

    async withTransactionAsync(task: () => Promise<void>) {
      try {
        await this.execAsync('BEGIN');
        await task();
        await this.execAsync('COMMIT');
      } catch (error) {
        await this.execAsync('ROLLBACK');
        throw error;
      }
    }

    async prepareAsync() {
      return {
        executeAsync: async ([collection, id, value]: string[]) => {
          this.rows.set(schluessel(collection, id), value);
        },
        finalizeAsync: async () => {},
      };
    }

    async runAsync(sql: string, params: string[]) {
      if (sql.startsWith('INSERT')) {
        this.rows.set(schluessel(params[0], params[1]), params[2]);
      } else if (params.length === 2) {
        this.rows.delete(schluessel(params[0], params[1]));
      } else {
        for (const key of [...this.rows.keys()]) {
          if (key.startsWith(`${params[0]}\u0000`)) this.rows.delete(key);
        }
      }
    }

    async getFirstAsync(_sql: string, [collection, id]: string[]) {
      const value = this.rows.get(schluessel(collection, id));
      return value === undefined ? null : { value };
    }

    async getAllAsync(_sql: string, [collection]: string[]) {
      return [...this.rows.entries()]
        .filter(([key]) => key.startsWith(`${collection}\u0000`))
        .map(([key, value]) => ({ id: key.split('\u0000')[1], value }));
    }
  }
  return { openDatabaseAsync: async () => new FakeDatabase() };
});

async function freshStore() {
  const store = createDataStore();
  await store.init();
  return store;
}

describe('SQLiteDataStore', () => {
  it('schreibt mit putMany innerhalb von transact, ohne eine zweite Transaktion zu öffnen', async () => {
    const store = await freshStore();
    await store.put('cards', 'alt', { reps: 1 });
    await transact(store, async (tx) => {
      await tx.clear('cards');
      await tx.putMany('cards', [{ id: 'neu', value: { reps: 2 } }]);
    });
    expect(await store.getEntries('cards')).toEqual([{ id: 'neu', value: { reps: 2 } }]);
  });

  it('nimmt bei einem Fehler in transact auch das putMany zurück', async () => {
    const store = await freshStore();
    await store.put('cards', 'alt', { reps: 1 });
    await expect(transact(store, async (tx) => {
      await tx.clear('cards');
      await tx.putMany('cards', [{ id: 'neu', value: { reps: 2 } }]);
      throw new Error('abgebrochen');
    })).rejects.toThrow('abgebrochen');
    expect(await store.getEntries('cards')).toEqual([{ id: 'alt', value: { reps: 1 } }]);
  });

  it('kann nach transact wieder eine eigene putMany-Transaktion öffnen', async () => {
    const store = await freshStore();
    await transact(store, async (tx) => {
      await tx.putMany('cards', [{ id: 'a', value: 1 }]);
    });
    await store.putMany('cards', [{ id: 'b', value: 2 }]);
    expect((await store.getEntries('cards')).map((entry) => entry.id).sort()).toEqual(['a', 'b']);
  });

  it('serialisiert paralleles putMany/put/get gegen laufendes transact ohne in Rollback zu geraten (P-1)', async () => {
    const store = await freshStore();
    await store.put('cards', 'alt', { reps: 1 });

    let releaseTx!: () => void;
    let enteredTx!: () => void;
    const txReady = new Promise<void>((resolve) => {
      enteredTx = resolve;
    });
    const txGate = new Promise<void>((resolve) => {
      releaseTx = resolve;
    });

    const failingTx = transact(store, async (tx) => {
      await tx.put('cards', 'tx-only', { reps: 99 });
      enteredTx();
      await txGate;
      throw new Error('rollback-test');
    });

    await txReady;

    let readFinishedBeforeTx = false;
    let writeFinishedBeforeTx = false;
    const queuedRead = store.get('cards', 'tx-only').then((val) => {
      readFinishedBeforeTx = true;
      return val;
    });
    const queuedPutMany = store.putMany('cards', [{ id: 'outside-batch', value: { reps: 2 } }]).then(() => {
      writeFinishedBeforeTx = true;
    });
    const queuedPut = store.put('cards', 'outside-single', { reps: 3 });

    await Promise.resolve();
    await Promise.resolve();
    expect(readFinishedBeforeTx).toBe(false);
    expect(writeFinishedBeforeTx).toBe(false);

    releaseTx();
    await expect(failingTx).rejects.toThrow('rollback-test');
    expect(await queuedRead).toBeNull();
    await Promise.all([queuedPutMany, queuedPut]);

    const entries = await store.getEntries('cards');
    expect(entries.map((e) => e.id).sort()).toEqual(['alt', 'outside-batch', 'outside-single']);
  });

  it('lehnt Zugriffe auf das Transaktions-Handle nach Ende der Transaktion ab (P-1)', async () => {
    const store = await freshStore();
    let leaked!: Awaited<Parameters<typeof transact>[1]> extends (tx: infer T) => Promise<unknown> ? T : never;
    await transact(store, async (tx) => {
      leaked = tx;
      await tx.put('cards', 'ok', { reps: 1 });
    });
    await expect(leaked.get('cards', 'ok')).rejects.toThrow(/abgeschlossen/);
    await expect(leaked.put('cards', 'spaet', { reps: 2 })).rejects.toThrow(/abgeschlossen/);
    await expect(leaked.putMany('cards', [])).rejects.toThrow(/abgeschlossen/);
  });

  it('spielt eine Sicherung ein (Karten, Protokoll, Lernweg)', async () => {
    const store = await freshStore();
    await store.put('cards', 'alt:de_to_th', { vocabId: 'alt', direction: 'de_to_th' });
    const summary = await applyBackupToStore({
      cards: [{ vocabId: 'w1', direction: 'de_to_th' }] as never,
      reviewLog: [{ date: '2026-09-01' }] as never,
      profile: null,
      learningPath: [{ id: 'learning-chapter:de_to_th:k1', value: true }],
    }, store);
    expect(summary.cards).toBe(1);
    expect((await store.getEntries('cards')).map((entry) => entry.id)).toEqual(['w1:de_to_th']);
    expect(await store.get('meta', 'learning-chapter:de_to_th:k1')).toBe(true);
  });
});
