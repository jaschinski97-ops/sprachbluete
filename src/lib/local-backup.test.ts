import { Platform } from 'react-native';

import { BackupError } from './backup';
import {
  BEFORE_RESTORE_FILE,
  dayFileName,
  deviceBackupFiles,
  listLocalBackups,
  LOCAL_BACKUP_DAYS,
  restoreLocalBackup,
  writeLocalBackup,
  type LocalBackupFiles,
} from './local-backup';
import { loadAllCardStates } from './repository';
import { MemoryDataStore } from './storage';
import type { FSRSCardState } from './fsrs/types';

// Stateful Dateisystem-Mock für `nativeFiles()` (P-8: atomares Schreiben über .tmp + move).
const mockFs = {
  files: new Map<string, string>(),
  dirs: new Set<string>(),
  moves: [] as { from: string; to: string; overwrite: boolean }[],
  failWrite: false,
  failMove: false,
};

jest.mock('expo-file-system', () => {
  const join = (parts: unknown[]) =>
    parts
      .map((part) => (typeof part === 'string' ? part : ((part as { uri?: string })?.uri ?? '')))
      .filter((segment) => segment.length > 0)
      .join('/');

  class MockDirectory {
    readonly uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists(): boolean {
      return mockFs.dirs.has(this.uri);
    }
    create(): void {
      mockFs.dirs.add(this.uri);
    }
    list(): MockFile[] {
      const prefix = `${this.uri}/`;
      return [...mockFs.files.keys()]
        .filter((uri) => uri.startsWith(prefix) && !uri.slice(prefix.length).includes('/'))
        .map((uri) => new MockFile(uri));
    }
  }

  class MockFile {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get name(): string {
      return this.uri.split('/').pop() ?? '';
    }
    get exists(): boolean {
      return mockFs.files.has(this.uri);
    }
    create(): void {
      mockFs.files.set(this.uri, '');
    }
    write(content: string): void {
      if (mockFs.failWrite) {
        mockFs.files.set(this.uri, content.slice(0, 5));
        throw new Error('disk full');
      }
      mockFs.files.set(this.uri, content);
    }
    async move(destination: MockFile, options?: { overwrite?: boolean }): Promise<void> {
      mockFs.moves.push({
        from: this.uri,
        to: destination.uri,
        overwrite: Boolean(options?.overwrite),
      });
      if (mockFs.failMove) throw new Error('move failed');
      const content = mockFs.files.get(this.uri);
      if (content === undefined) throw new Error('missing source');
      if (options?.overwrite) mockFs.files.delete(destination.uri);
      if (mockFs.files.has(destination.uri)) throw new Error('destination exists');
      mockFs.files.set(destination.uri, content);
      mockFs.files.delete(this.uri);
      this.uri = destination.uri;
    }
    delete(): void {
      mockFs.files.delete(this.uri);
    }
    async text(): Promise<string> {
      return mockFs.files.get(this.uri) ?? '';
    }
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: { document: { uri: 'file:///mock-docs' } },
  };
});

const REAL_PLATFORM_OS = Platform.OS;

beforeEach(() => {
  mockFs.files.clear();
  mockFs.dirs.clear();
  mockFs.moves.length = 0;
  mockFs.failWrite = false;
  mockFs.failMove = false;
});

afterEach(() => {
  Platform.OS = REAL_PLATFORM_OS;
});

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 10, 8, 12).getTime();

function memoryFiles(keep = LOCAL_BACKUP_DAYS): LocalBackupFiles & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    keep,
    list: async () => [...data.keys()],
    read: async (name) => data.get(name) ?? null,
    write: async (name, text) => {
      data.set(name, text);
    },
    remove: async (name) => {
      data.delete(name);
    },
  };
}

async function freshStore() {
  const store = new MemoryDataStore();
  await store.init();
  return store;
}

function card(vocabId: string, reps = 1): FSRSCardState {
  return {
    vocabId, direction: 'de_to_es', state: 'review', difficulty: 5, stability: 10,
    due: T0, lastReview: T0 - DAY, reps, lapses: 0,
  };
}

test('ein leerer Lernstand wird nicht geschrieben', async () => {
  const files = memoryFiles();
  expect(await writeLocalBackup({ store: await freshStore(), files, now: T0 })).toBe('empty');
  expect(files.data.size).toBe(0);
});

test('eine Datei je Tag, die ältesten fallen weg', async () => {
  const store = await freshStore();
  await store.put('cards', 'a:de_to_es', card('a'));
  const files = memoryFiles(3);
  for (let day = 0; day < 5; day++) {
    expect(await writeLocalBackup({ store, files, now: T0 + day * DAY })).toBe('written');
  }
  // Zweimal am selben Tag ersetzt die Tagesdatei.
  await writeLocalBackup({ store, files, now: T0 + 4 * DAY + 1000 });
  const list = await listLocalBackups(files);
  expect(list.map((backup) => backup.name)).toEqual([
    dayFileName(T0 + 4 * DAY), dayFileName(T0 + 3 * DAY), dayFileName(T0 + 2 * DAY),
  ]);
  expect(list[0].day).toBe('2026-11-12');
});

test('Zurückholen legt den Stand davor ab und lässt sich zurücknehmen', async () => {
  const store = await freshStore();
  const files = memoryFiles();
  await store.put('cards', 'a:de_to_es', card('a'));
  await store.put('meta', 'learning-chapter:de_to_es:x', true);
  await writeLocalBackup({ store, files, now: T0 });

  // Später: mehr gelernt, ein Kapitel mehr.
  await store.put('cards', 'b:de_to_es', card('b'));
  await store.put('meta', 'learning-chapter:de_to_es:y', true);

  const summary = await restoreLocalBackup(dayFileName(T0), { store, files, now: T0 + DAY });
  expect(summary).toMatchObject({ cards: 1, chapters: 1 });
  expect((await loadAllCardStates(store)).map((entry) => entry.vocabId)).toEqual(['a']);
  expect(await store.get('meta', 'learning-chapter:de_to_es:y')).toBeNull();

  const list = await listLocalBackups(files);
  expect(list[list.length - 1]).toEqual({ name: BEFORE_RESTORE_FILE, day: null });

  // Zurücknehmen bringt den späteren Stand wieder.
  await restoreLocalBackup(BEFORE_RESTORE_FILE, { store, files, now: T0 + DAY });
  expect((await loadAllCardStates(store)).map((entry) => entry.vocabId).sort()).toEqual(['a', 'b']);
  expect(await store.get('meta', 'learning-chapter:de_to_es:y')).toBe(true);
});

test('eine unbrauchbare Sicherung ändert nichts', async () => {
  const store = await freshStore();
  const files = memoryFiles();
  await store.put('cards', 'a:de_to_es', card('a'));
  files.data.set('sicherung-2026-11-01.json', '{kaputt');
  await expect(restoreLocalBackup('sicherung-2026-11-01.json', { store, files })).rejects.toBeInstanceOf(BackupError);
  await expect(restoreLocalBackup('fehlt.json', { store, files })).rejects.toBeInstanceOf(BackupError);
  expect(await loadAllCardStates(store)).toHaveLength(1);
  expect(files.data.has(BEFORE_RESTORE_FILE)).toBe(false);
});

test('fremde Dateien im Ordner werden nicht angezeigt', async () => {
  const files = memoryFiles();
  files.data.set('notiz.txt', 'x');
  files.data.set('sicherung-2026-11-01.json', '{}');
  expect(await listLocalBackups(files)).toEqual([{ name: 'sicherung-2026-11-01.json', day: '2026-11-01' }]);
});

test('nativeFiles schreibt atomar über .tmp und move mit overwrite und lässt Altdatei bei Fehler intakt (P-8)', async () => {
  Platform.OS = 'ios';
  const files = deviceBackupFiles();
  const name = 'sicherung-2026-11-08.json';

  await files.write(name, '{"stand":"alt"}');
  expect(mockFs.moves).toEqual([
    {
      from: `file:///mock-docs/sicherungen/${name}.tmp`,
      to: `file:///mock-docs/sicherungen/${name}`,
      overwrite: true,
    },
  ]);
  expect(await files.read(name)).toBe('{"stand":"alt"}');
  expect(mockFs.files.has(`file:///mock-docs/sicherungen/${name}.tmp`)).toBe(false);

  mockFs.failWrite = true;
  await expect(files.write(name, '{"stand":"neu"}')).rejects.toThrow('disk full');
  expect(await files.read(name)).toBe('{"stand":"alt"}');
  expect(mockFs.files.has(`file:///mock-docs/sicherungen/${name}.tmp`)).toBe(false);

  mockFs.failWrite = false;
  mockFs.failMove = true;
  await expect(files.write(name, '{"stand":"neu"}')).rejects.toThrow('move failed');
  expect(await files.read(name)).toBe('{"stand":"alt"}');
  expect(mockFs.files.has(`file:///mock-docs/sicherungen/${name}.tmp`)).toBe(false);
});

test('writeLocalBackup wird während laufendem Restore übersprungen und danach wieder ausgeführt (P-4)', async () => {
  const store = await freshStore();
  await store.put('cards', 'a:de_to_es', card('a'));
  const base = memoryFiles();
  await writeLocalBackup({ store, files: base, now: T0 });

  let enteredRead!: () => void;
  let releaseRead!: () => void;
  const readStarted = new Promise<void>((resolve) => {
    enteredRead = resolve;
  });
  const readGate = new Promise<void>((resolve) => {
    releaseRead = resolve;
  });
  const gatedFiles: LocalBackupFiles = {
    ...base,
    read: async (name) => {
      enteredRead();
      await readGate;
      return base.read(name);
    },
  };

  const restorePromise = restoreLocalBackup(dayFileName(T0), { store, files: gatedFiles, now: T0 + DAY });
  await readStarted;

  expect(await writeLocalBackup({ store, files: base, now: T0 + DAY })).toBe('skipped');

  releaseRead();
  await restorePromise;

  expect(await writeLocalBackup({ store, files: base, now: T0 + DAY })).toBe('written');
});

test('restoreLocalBackup wartet auf eine bereits laufende lokale Sicherung (P-4)', async () => {
  const store = await freshStore();
  await store.put('cards', 'a:de_to_es', card('a'));
  const base = memoryFiles();
  await writeLocalBackup({ store, files: base, now: T0 });
  const order: string[] = [];

  let enteredWrite!: () => void;
  let releaseWrite!: () => void;
  const writeStarted = new Promise<void>((resolve) => {
    enteredWrite = resolve;
  });
  const writeGate = new Promise<void>((resolve) => {
    releaseWrite = resolve;
  });

  const backupFiles: LocalBackupFiles = {
    ...base,
    write: async (name, text) => {
      order.push('backup-write-start');
      enteredWrite();
      await writeGate;
      await base.write(name, text);
      order.push('backup-write-end');
    },
  };
  const restoreFiles: LocalBackupFiles = {
    ...base,
    read: async (name) => {
      order.push('restore-read');
      return base.read(name);
    },
  };

  const backupPromise = writeLocalBackup({ store, files: backupFiles, now: T0 + DAY });
  await writeStarted;
  const restorePromise = restoreLocalBackup(dayFileName(T0), { store, files: restoreFiles, now: T0 + DAY });

  await Promise.resolve();
  expect(order).toEqual(['backup-write-start']);

  releaseWrite();
  await Promise.all([backupPromise, restorePromise]);
  expect(order).toEqual(['backup-write-start', 'backup-write-end', 'restore-read']);
});
