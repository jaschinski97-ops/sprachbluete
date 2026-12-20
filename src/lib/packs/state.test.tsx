/**
 * Der Oberflächen-Zustand der Sprachpakete: Abfrage nur einmal je App-Start,
 * Fortschritt während des Downloads, Fehler ohne Absturz.
 */
import { act, create } from 'react-test-renderer';

import { installLanguagePack, latestPackRelease, uninstallLanguagePack } from './downloader';
import { activePack } from './store';
import {
  downloadPack,
  megabytes,
  packActionFor,
  refreshPack,
  removePack,
  resetPackState,
  updateAvailable,
  usePackStatus,
  type PackStatus,
} from './state';

jest.mock('../content/bundled', () => ({ mediaFromPacks: () => true }));
jest.mock('./store', () => ({ activePack: jest.fn() }));
jest.mock('./downloader', () => ({
  installLanguagePack: jest.fn(),
  latestPackRelease: jest.fn(),
  uninstallLanguagePack: jest.fn(),
}));

const mockActive = activePack as jest.MockedFunction<typeof activePack>;
const mockLatest = latestPackRelease as jest.MockedFunction<typeof latestPackRelease>;
const mockInstall = installLanguagePack as jest.MockedFunction<typeof installLanguagePack>;
const mockUninstall = uninstallLanguagePack as jest.MockedFunction<typeof uninstallLanguagePack>;

// Den Zustand ohne Komponente lesen: usePackStatus nutzt useSyncExternalStore,
// der Snapshot-Getter ist derselbe — hier über einen minimalen Render mit
// sofortigem Unmount, damit keine offenen Listener act()-Warnungen auslösen.
function lies(language: 'th'): PackStatus {
  let wert: PackStatus | null = null;
  let baum: ReturnType<typeof create> | null = null;
  function Probe() { wert = usePackStatus(language); return null; }
  act(() => { baum = create(<Probe />); });
  act(() => { baum?.unmount(); });
  return wert!;
}

beforeEach(() => {
  resetPackState();
  jest.clearAllMocks();
});

test('refreshPack liest den installierten Stand und fragt die neueste Version nur einmal ab', async () => {
  mockActive.mockResolvedValue({ language: 'th', version: 2 } as never);
  mockLatest.mockResolvedValue({ version: 3, zipBytes: 98 * 1024 * 1024 });
  await refreshPack('th');
  await refreshPack('th');
  expect(mockLatest).toHaveBeenCalledTimes(1);
  const status = lies('th');
  expect(status.installed).toBe(2);
  expect(status.latest).toEqual({ version: 3, zipBytes: 98 * 1024 * 1024 });
  expect(updateAvailable(status)).toBe(true);
});

test('offline: kein Absturz, die nächste Abfrage versucht es erneut', async () => {
  mockActive.mockResolvedValue(null);
  mockLatest.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(null);
  await refreshPack('th');
  expect(lies('th').latest).toBeUndefined();
  await refreshPack('th');
  expect(lies('th').latest).toBeNull();
});

test('downloadPack meldet Fortschritt und danach die installierte Version', async () => {
  const stände: number[] = [];
  mockInstall.mockImplementation(async (_language, options) => {
    options?.onProgress?.({ stage: 'download', language: 'th', version: 1, bytesWritten: 50, totalBytes: 100 });
    stände.push(lies('th').progress);
    options?.onProgress?.({ stage: 'extract', language: 'th', version: 1 });
    stände.push(lies('th').phase === 'installing' ? 1 : -1);
    return { language: 'th', version: 1, uri: 'file:///packs/th/v1', manifest: {} as never };
  });
  await expect(downloadPack('th')).resolves.toBe(true);
  expect(stände).toEqual([0.5, 1]);
  expect(lies('th')).toMatchObject({ installed: 1, phase: 'idle' });
});

test('ein fehlgeschlagener Download landet als Fehler im Zustand', async () => {
  mockInstall.mockRejectedValue(new Error('HTTP 404'));
  await expect(downloadPack('th')).resolves.toBe(false);
  expect(lies('th').phase).toBe('error');
});

test('megabytes rundet für Knöpfe und zeigt nie 0 MB', () => {
  expect(megabytes(98 * 1024 * 1024)).toBe('98 MB');
  expect(megabytes(1000)).toBe('1 MB');
});

describe('packActionFor — Download neben „Lernen“ (22.10.2026)', () => {
  const basis: PackStatus = { installed: null, latest: undefined, phase: 'idle', progress: 0 };

  it('bietet ohne Paket den Download an, mit Größe sobald bekannt', () => {
    expect(packActionFor(basis)).toEqual({ kind: 'download', zipBytes: null });
    expect(packActionFor({ ...basis, latest: { version: 1, zipBytes: 5 } })).toEqual({ kind: 'download', zipBytes: 5 });
  });

  it('zeigt keinen Knopf, wenn sicher nichts veröffentlicht ist', () => {
    expect(packActionFor({ ...basis, latest: null })).toBeNull();
  });

  it('zeigt den Fortschritt während Download und Einrichtung', () => {
    expect(packActionFor({ ...basis, phase: 'downloading', progress: 0.4 })).toEqual({ kind: 'busy', phase: 'downloading', progress: 0.4 });
    expect(packActionFor({ ...basis, phase: 'installing', progress: 1 })?.kind).toBe('busy');
  });

  it('bietet nach einem Fehler erneut den Download an', () => {
    expect(packActionFor({ ...basis, phase: 'error', latest: { version: 1, zipBytes: 5 } })?.kind).toBe('download');
  });

  it('verschwindet bei aktuellem Paket und meldet neuere Versionen', () => {
    expect(packActionFor({ ...basis, installed: 2, latest: { version: 2, zipBytes: 5 } })).toBeNull();
    expect(packActionFor({ ...basis, installed: 2, latest: undefined })).toBeNull();
    expect(packActionFor({ ...basis, installed: 1, latest: { version: 2, zipBytes: 9 } })).toEqual({ kind: 'update', zipBytes: 9 });
  });
});

describe('Regressions P-11', () => {
  it('verspätetes refreshPack überschreibt keine frische Installation', async () => {
    let resolveActive!: (value: null) => void;
    mockActive.mockImplementation(() => new Promise((resolve) => { resolveActive = resolve; }));
    mockLatest.mockResolvedValue({ version: 2, zipBytes: 100 });
    mockInstall.mockResolvedValue({ language: 'th', version: 2, uri: 'file:///packs/th/v2', manifest: {} as never });

    const refreshing = refreshPack('th');
    await expect(downloadPack('th')).resolves.toBe(true);
    resolveActive(null);
    await refreshing;

    expect(lies('th').installed).toBe(2);
    expect(lies('th').latest).toEqual({ version: 2, zipBytes: 100 });
  });

  it('removePack bricht laufenden Download ab und verhindert Re-Installation oder Fehlerstatus', async () => {
    let capturedSignal: AbortSignal | undefined;
    let finishInstall!: (value: { language: 'th'; version: 2; uri: string; manifest: never }) => void;
    mockInstall.mockImplementation((_language, options) => {
      capturedSignal = options?.signal;
      return new Promise((resolve) => { finishInstall = resolve; });
    });
    mockUninstall.mockResolvedValue();

    const downloading = downloadPack('th');
    await removePack('th');
    expect(capturedSignal?.aborted).toBe(true);

    finishInstall({ language: 'th', version: 2, uri: 'file:///packs/th/v2', manifest: {} as never });
    await expect(downloading).resolves.toBe(false);
    expect(lies('th')).toMatchObject({ installed: null, phase: 'idle', progress: 0 });
  });
});
