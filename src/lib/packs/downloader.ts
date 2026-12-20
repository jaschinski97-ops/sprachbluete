/**
 * Download und Installation eines Sprachpakets.
 *
 * Ablauf (jeder Schritt kann abbrechen; dann bleibt der bisherige Zustand
 * unangetastet und der Zwischenstand wird weggeraeumt):
 *
 *   1. Zielversion bestimmen (Override: index.json, GitHub: Releases-API).
 *   2. Manifest (Sidecar) laden und strikt validieren.
 *   3. Zip in den App-Cache laden, Fortschritt melden; Byte-Check gegen
 *      `zipBytes` aus dem Manifest — ein abgeschnittener Download wird nie
 *      entpackt.
 *   4. Entpacken ueber den injizierten PackExtractor.
 *   5. Gegenprobe: Dateianzahl und Gesamtbytes gegen `totals`.
 *   6. Aktivieren, Cache-Zip loeschen, alte Versionen wegraeumen.
 *
 * sha256-Einzelpruefung der entpackten Dateien auf dem Geraet ist bewusst
 * noch nicht drin (dafuer braucht es expo-crypto als Abhaengigkeit — siehe
 * Report); das Manifest traegt die Pruefsummen bereits fuer diesen Schritt.
 */

import { Directory, File, Paths, type DownloadTask } from 'expo-file-system';

import type { PackLanguage, PackReleaseInfo } from './manifest';
import { validatePackManifest } from './manifest';
import {
  GITHUB_RELEASES_PER_PAGE,
  githubReleasesApiUrl,
  loadPackConfig,
  packIndexUrl,
  packManifestUrl,
  packZipName,
  packZipUrl,
  type PackConfig,
} from './config';
import { createPackExtractor, type PackExtractor } from './extractor';
import {
  activatePack,
  deactivatePack,
  installedVersions,
  installedPackUri,
  packsRootUri,
  pruneOldVersions,
  removePack,
} from './store';
import { invalidatePackCache } from './loader';

export type PackDownloadStage = 'version' | 'manifest' | 'download' | 'verify' | 'extract' | 'activate' | 'cleanup';

export type PackDownloadProgress = {
  stage: PackDownloadStage;
  language: PackLanguage;
  version: number;
  bytesWritten?: number;
  totalBytes?: number;
};

export type InstallPackOptions = {
  /** Gewuenschte Version; ohne wird die neueste verfuegbare genommen. */
  version?: number;
  onProgress?: (progress: PackDownloadProgress) => void;
  signal?: AbortSignal;
  /** Abhaengigkeiten — nur fuer Tests (sonst: echtes fetch, nativer Extraktor). */
  deps?: {
    fetch?: typeof fetch;
    extractor?: PackExtractor | null;
    config?: PackConfig;
  };
};

export class PackInstallError extends Error {
  constructor(message: string, readonly stage: PackDownloadStage) {
    super(message);
  }
}

/** Reine Versionswahl — getestet ohne Netz. */
export function choosePackVersion(installed: number[], available: number[], preferred?: number): number | null {
  if (available.length === 0) return null;
  if (preferred !== undefined) {
    return available.includes(preferred) ? preferred : null;
  }
  return Math.max(...available);
}

type FetchLike = typeof fetch;

/** JSON.parse mit sauberem PackInstallError statt rohem SyntaxError (Review P2-4). */
function parseJsonOrThrow(raw: string, stage: 'version' | 'manifest'): unknown {
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new PackInstallError(`Ungueltiges JSON (${stage}): ${(error as Error).message}`, stage);
  }
}

async function fetchText(
  url: string,
  fetchImpl: FetchLike,
  signal?: AbortSignal,
  stage: 'version' | 'manifest' = 'manifest'
): Promise<string> {
  const response = await fetchImpl(url, { signal });
  if (!response.ok) throw new PackInstallError(`HTTP ${response.status} bei ${url}`, stage);
  return response.text();
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const error = new Error('Download abgebrochen.');
  error.name = 'AbortError';
  throw error;
}

type IndexJson = { versions?: unknown; latest?: unknown };

const MAX_GITHUB_RELEASE_PAGES = 10;

async function fetchAvailableVersions(
  config: PackConfig,
  language: PackLanguage,
  fetchImpl: FetchLike,
  signal?: AbortSignal
): Promise<number[]> {
  const indexUrl = packIndexUrl(config, language);
  if (indexUrl) {
    const raw = await fetchText(indexUrl, fetchImpl, signal, 'version');
    const index = parseJsonOrThrow(raw, 'version');
    if (!index || typeof index !== 'object' || Array.isArray(index)) return [];
    const rawVersions = (index as IndexJson).versions;
    const versions = Array.isArray(rawVersions)
      ? rawVersions.filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1)
      : [];
    return versions.sort((a, b) => a - b);
  }
  // GitHub: Releases-Liste seitenweise laden, Tags nach pack-<lang>-v<N> filtern.
  const pattern = new RegExp(`^pack-${language}-v(\\d+)$`);
  const versions = new Set<number>();
  for (let page = 1; page <= MAX_GITHUB_RELEASE_PAGES; page += 1) {
    if (page > 1) throwIfAborted(signal);
    const raw = await fetchText(githubReleasesApiUrl(config.repo, page), fetchImpl, signal, 'version');
    const parsed = parseJsonOrThrow(raw, 'version');
    if (!Array.isArray(parsed)) {
      throw new PackInstallError('GitHub-Releases-Antwort ist kein Array.', 'version');
    }
    for (const release of parsed) {
      const match =
        release && typeof release === 'object' && typeof (release as { tag_name?: unknown }).tag_name === 'string'
          ? pattern.exec((release as { tag_name: string }).tag_name)
          : null;
      const version = match ? Number(match[1]) : null;
      if (version !== null && Number.isInteger(version) && version >= 1) versions.add(version);
    }
    if (parsed.length < GITHUB_RELEASES_PER_PAGE) break;
  }
  return [...versions].sort((a, b) => a - b);
}

async function fetchReleaseInfo(
  config: PackConfig,
  language: PackLanguage,
  version: number,
  fetchImpl: FetchLike,
  signal?: AbortSignal
): Promise<PackReleaseInfo> {
  const raw = await fetchText(packManifestUrl(config, language, version), fetchImpl, signal, 'manifest');
  const manifest = validatePackManifest(parseJsonOrThrow(raw, 'manifest'), { language, version }) as PackReleaseInfo;
  if (typeof manifest.zipBytes !== 'number' || manifest.zipBytes <= 0) {
    throw new PackInstallError('Manifest ohne gueltiges zipBytes — Byte-Check unmoeglich.', 'manifest');
  }
  return manifest;
}

/** Neueste veröffentlichte Version samt Zip-Größe — für „Laden · 98 MB“. */
export type LatestPackRelease = { version: number; zipBytes: number };

/**
 * Fragt die neueste veröffentlichte Paketversion ab (Releases-Liste plus
 * Manifest, beides klein). `null`, wenn es für die Sprache noch kein Release
 * gibt; Netzfehler werfen.
 */
export async function latestPackRelease(
  language: PackLanguage,
  deps: { fetch?: FetchLike; config?: PackConfig; signal?: AbortSignal } = {}
): Promise<LatestPackRelease | null> {
  const fetchImpl = deps.fetch ?? fetch;
  const config = deps.config ?? loadPackConfig();
  const available = await fetchAvailableVersions(config, language, fetchImpl, deps.signal);
  const version = choosePackVersion([], available);
  if (version === null) return null;
  const release = await fetchReleaseInfo(config, language, version, fetchImpl, deps.signal);
  return { version, zipBytes: release.zipBytes };
}

function isFileAvailable(): boolean {
  return packsRootUri() !== null;
}

/**
 * Installiert (oder aktualisiert) das Sprachpaket und macht es aktiv.
 * Liefert URI und Version des aktiven Pakets.
 */
export async function installLanguagePack(
  language: PackLanguage,
  options: InstallPackOptions = {}
): Promise<InstalledPackResult> {
  // Fremde Fehler tragen den Schritt im Text (28.10.2026): Auf dem iPhone
  // stand nur „undefined is not a function“, ohne zu verraten, wo.
  let schritt: PackDownloadStage = 'version';
  const onProgress = options.onProgress;
  try {
    return await installiere(language, {
      ...options,
      onProgress: (progress) => {
        // `cleanup` meldet der finally-Block auch im Fehlerfall — er ist nie die Ursache.
        if (progress.stage !== 'cleanup') schritt = progress.stage;
        onProgress?.(progress);
      },
    });
  } catch (error) {
    if (error instanceof PackInstallError || (error as Error)?.name === 'AbortError') throw error;
    const text = error instanceof Error ? error.message : String(error);
    throw new PackInstallError(`[${schritt}] ${text}`, schritt);
  }
}

async function installiere(language: PackLanguage, options: InstallPackOptions): Promise<InstalledPackResult> {
  const { version: preferred, onProgress, signal, deps } = options;
  const fetchImpl = deps?.fetch ?? fetch;
  const config = deps?.config ?? loadPackConfig();
  const report = (stage: PackDownloadStage, extra: Partial<PackDownloadProgress> = {}) =>
    onProgress?.({ stage, language, version: -1, ...extra });

  if (!isFileAvailable()) {
    throw new PackInstallError('Dateisystem nicht verfuegbar (Web ohne Paket-Support?).', 'download');
  }

  report('version');
  const available = await fetchAvailableVersions(config, language, fetchImpl, signal);
  const version = choosePackVersion(await installedVersions(language), available, preferred);
  if (version === null) {
    throw new PackInstallError(
      preferred !== undefined
        ? `Version ${preferred} ist nicht verfuegbar (verfuegbar: ${available.join(', ') || 'keine'}).`
        : 'Kein Paket-Release gefunden.',
      'version'
    );
  }

  const release = await fetchReleaseInfo(config, language, version, fetchImpl, signal);
  report('manifest', { version });

  const root = packsRootUri() as string;
  const cacheRoot = Paths.cache.uri.replace(/\/$/, '');
  const zipName = packZipName(language, version);
  const destUri = installedPackUri(language, version) as string;
  const stagingUri = `${destUri}.tmp`;
  const cacheZipUri = `${cacheRoot}/${zipName}`;

  try {
    // 3. Zip laden (App-Cache, nicht iCloud-Backup-Dokumente), Fortschritt, Byte-Check.
    report('download', { version, bytesWritten: 0, totalBytes: release.zipBytes });
    const cacheDir = new Directory(cacheRoot);
    if (!cacheDir.exists) cacheDir.create({ intermediates: true, idempotent: true });
    cleanupStaleCacheZips(cacheRoot, language, zipName);
    const zipFile = new File(cacheZipUri);
    if (zipFile.exists) zipFile.delete();
    throwIfAborted(signal);
    const task: DownloadTask = File.createDownloadTask(packZipUrl(config, language, version), zipFile, {
      onProgress: ({ bytesWritten, totalBytes }) =>
        onProgress?.({ stage: 'download', language, version, bytesWritten, totalBytes }),
      signal,
    });
    await task.downloadAsync();
    throwIfAborted(signal);
    if (!zipFile.exists || zipFile.size !== release.zipBytes) {
      throw new PackInstallError(
        `Zip-Byte-Check fehlgeschlagen: ${zipFile.exists ? zipFile.size : 'fehlt'} statt ${release.zipBytes} Byte.`,
        'verify'
      );
    }

    // 4. Entpacken in Staging-Ordner (`v<N>.tmp`) — laufendes `v<N>` bleibt unberührt.
    report('extract', { version });
    const extractor = deps?.extractor !== undefined ? deps.extractor : createPackExtractor();
    if (!extractor) {
      throw new PackInstallError(
        'Kein Entpacker verfuegbar — react-native-zip-archive ist nicht installiert.',
        'extract'
      );
    }
    // Sprachordner vor dem Entpacken anlegen (28.10.2026): Beim ersten Download
    // gab es `Dokumente/packs/<lang>` noch nicht.
    const languageDir = new Directory(`${root}/${language}`);
    if (!languageDir.exists) languageDir.create({ intermediates: true, idempotent: true });
    await deleteDirectoryIfExists(stagingUri);
    try {
      throwIfAborted(signal);
      await extractor.extract(zipFile.uri, stagingUri);
      throwIfAborted(signal);

      // 5. Gegenprobe im Staging-Ordner gegen das Manifest (Dateianzahl + Bytes).
      report('verify', { version });
      await verifyExtractedPack(stagingUri, release);
      throwIfAborted(signal);

      // Erst nach erfolgreicher Verifikation atomar tauschen (mit Rollback).
      await swapVerifiedDirectory(destUri, stagingUri, version);
    } catch (error) {
      // Halb entpackten oder korrupten Staging-Stand nie zurücklassen.
      await deleteDirectoryIfExists(stagingUri);
      throw error;
    }
  } finally {
    // 6. Cache-Zip weg, egal wie es ausgegangen ist.
    report('cleanup', { version });
    try {
      const zipFile = new File(cacheZipUri);
      if (zipFile.exists) zipFile.delete();
    } catch {
      // Cache-Datei verschenkt nicht ihre Aufmerksamkeit.
    }
  }

  // 6b. Aktivieren, Loader-Cache verwerfen, alte Versionen wegraeumen.
  throwIfAborted(signal);
  report('activate', { version });
  await activatePack(language, version);
  invalidatePackCache(language);
  await pruneOldVersions(language, version).catch(() => []);

  return { language, version, uri: destUri, manifest: release };
}

export type InstalledPackResult = {
  language: PackLanguage;
  version: number;
  uri: string;
  manifest: PackReleaseInfo;
};

async function deleteDirectoryIfExists(uri: string): Promise<void> {
  try {
    const directory = new Directory(uri);
    if (directory.exists) directory.delete();
  } catch {
    // Nie angelegt — gut.
  }
}

function cleanupStaleCacheZips(cacheRoot: string, language: PackLanguage, currentZipName: string): void {
  try {
    const cacheDir = new Directory(cacheRoot);
    if (!cacheDir.exists) return;
    const prefix = `thai-pack-${language}-v`;
    for (const item of cacheDir.list()) {
      if (item instanceof File && item.name.startsWith(prefix) && item.name.endsWith('.zip') && item.name !== currentZipName) {
        try {
          if (item.exists) item.delete();
        } catch {
          // Altlast darf die neue Installation nicht blockieren.
        }
      }
    }
  } catch {
    // Cache-Auflistung ist best-effort.
  }
}

async function swapVerifiedDirectory(destUri: string, stagingUri: string, version: number): Promise<void> {
  const backupUri = `${destUri}.old`;
  const destDir = new Directory(destUri);
  const stagingDir = new Directory(stagingUri);
  const backupDir = new Directory(backupUri);
  const destName = `v${version}`;
  const backupName = `${destName}.old`;

  await deleteDirectoryIfExists(backupUri);
  let movedOld = false;
  if (destDir.exists) {
    destDir.rename(backupName);
    movedOld = true;
  }
  try {
    stagingDir.rename(destName);
  } catch (error) {
    if (movedOld) {
      try {
        if (!new Directory(destUri).exists && backupDir.exists) {
          backupDir.rename(destName);
        }
      } catch {
        // Rollback best-effort; ursprünglicher Fehler bleibt sichtbar.
      }
    }
    throw error;
  }
  await deleteDirectoryIfExists(backupUri);
}

/**
 * Prueft das entpackte Paket gegen das Manifest: jede Datei da und
 * dateigenau gross, Summen stimmen. sha256 je Datei folgt mit
 * expo-crypto (TODO, siehe Kopf).
 */
async function verifyExtractedPack(
  dirUri: string,
  release: PackReleaseInfo
): Promise<void> {
  let bytes = 0;
  for (const file of release.files) {
    const extracted = new File(`${dirUri}/${file.path}`);
    if (!extracted.exists) {
      throw new PackInstallError(`Entpacktes Paket unvollstaendig: ${file.path} fehlt.`, 'verify');
    }
    if (extracted.size !== file.bytes) {
      throw new PackInstallError(
        `Dateigroesse weicht ab bei ${file.path}: ${extracted.size} statt ${file.bytes}.`,
        'verify'
      );
    }
    bytes += extracted.size;
  }
  if (bytes !== release.totals.bytes) {
    throw new PackInstallError(
      `Gesamtgroesse weicht ab: ${bytes} statt ${release.totals.bytes}.`,
      'verify'
    );
  }
}

/** Deaktiviert und entfernt alle Pakete einer Sprache (Einstellungen/Debug). */
export async function uninstallLanguagePack(language: PackLanguage): Promise<void> {
  await deactivatePack(language);
  invalidatePackCache(language);
  for (const version of await installedVersions(language)) {
    await removePack(language, version);
  }
}
