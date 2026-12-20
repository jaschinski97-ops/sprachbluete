import { Platform } from 'react-native';

import { enthaeltSprache, istKurz, spracherkennung } from './recognition';

type Listener = (event: Record<string, unknown>) => void;

const mockListeners = new Map<string, Set<Listener>>();
const mockStart = jest.fn();
const mockAbort = jest.fn();
const mockRequestPermissions = jest.fn();
const mockGetSupportedLocales = jest.fn();

jest.mock('expo-speech-recognition', () => ({
  AudioEncodingAndroid: { ENCODING_PCM_16BIT: 2 },
  ExpoSpeechRecognitionModule: {
    addListener(event: string, listener: Listener) {
      let set = mockListeners.get(event);
      if (!set) {
        set = new Set();
        mockListeners.set(event, set);
      }
      set.add(listener);
      return {
        remove() {
          set?.delete(listener);
        },
      };
    },
    start: (options: unknown) => mockStart(options),
    abort: () => mockAbort(),
    requestPermissionsAsync: () => mockRequestPermissions(),
    getSupportedLocales: (options: unknown) => mockGetSupportedLocales(options),
    androidTriggerOfflineModelDownload: jest.fn(),
  },
}));

function emit(event: string, payload: Record<string, unknown> = {}) {
  for (const listener of [...(mockListeners.get(event) ?? [])]) {
    listener(payload);
  }
}

describe('enthaeltSprache (I-1)', () => {
  it('akzeptiert exakte Treffer, Unterstrich-Schreibweise und Basis-Subtag', () => {
    expect(enthaeltSprache(['th_TH'], 'th-TH')).toBe(true);
    expect(enthaeltSprache(['th-TH'], 'th_TH')).toBe(true);
    expect(enthaeltSprache(['de-DE'], 'de')).toBe(true);
    expect(enthaeltSprache(['th'], 'th-TH')).toBe(true);
  });

  it('lehnt abweichende Regional-Subtags ab', () => {
    expect(enthaeltSprache(['zh-TW'], 'zh-CN')).toBe(false);
    expect(enthaeltSprache(['pt-PT'], 'pt-BR')).toBe(false);
    expect(enthaeltSprache(['en-GB'], 'en-US')).toBe(false);
    expect(enthaeltSprache(['fr-CA'], 'fr-FR')).toBe(false);
  });
});

describe('istKurz (I-9)', () => {
  it('nutzt fuer Sprachen ohne Wortabstand die kleinere Zeichengrenze (<= 6)', () => {
    expect(istKurz('zh-CN', ['你好'])).toBe(true);
    expect(istKurz('zh', ['我明天去北京'])).toBe(true);
    expect(istKurz('zh-CN', ['我明天想去北京'])).toBe(false);
    expect(istKurz('th-TH', ['กิน'])).toBe(true);
    expect(istKurz('th-TH', ['วันนี้ผมไปตลาด'])).toBe(false);
    expect(istKurz('ja-JP', ['はい'])).toBe(true);
    expect(istKurz('ja-JP', ['今日はいい天気です'])).toBe(false);
  });

  it('behält die bisherige Grenze fuer Sprachen mit Wortabstand', () => {
    expect(istKurz('de-DE', ['Guten Tag'])).toBe(true);
    expect(istKurz('de-DE', ['Ich gehe heim'])).toBe(false);
    expect(istKurz('en-US', ['Extraordinary'])).toBe(true);
    expect(istKurz('en-US', ['Supercalifragilistic'])).toBe(false);
  });
});

describe('geraeteNaht Serialisierung (I-4)', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    mockListeners.clear();
    mockStart.mockReset();
    mockAbort.mockReset();
    mockRequestPermissions.mockReset().mockResolvedValue({ granted: true });
    mockGetSupportedLocales.mockReset().mockResolvedValue({
      locales: ['de-DE'],
      installedLocales: ['de-DE'],
    });
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
  });

  it('serialisiert ueberlappende erkenneDatei-Aufrufe mit abort() und Generation', async () => {
    jest.useFakeTimers();
    try {
      const naht = spracherkennung();
      expect(naht.art).toBe('geraet');

      let markFirstStarted!: () => void;
      let markSecondStarted!: () => void;
      const firstStarted = new Promise<void>((resolve) => {
        markFirstStarted = resolve;
      });
      const secondStarted = new Promise<void>((resolve) => {
        markSecondStarted = resolve;
      });
      mockStart
        .mockImplementationOnce(() => markFirstStarted())
        .mockImplementationOnce(() => markSecondStarted());

      mockAbort.mockImplementation(() => {
        // Simuliere verspätetes Ergebnis und synchrones end des ersten Laufs.
        emit('result', { isFinal: true, results: [{ transcript: 'alt' }] });
        emit('end');
      });

      const first = naht.erkenneDatei!({ uri: 'file:///1.wav', language: 'de-DE', hinweise: ['eins'] });
      await firstStarted;
      expect(mockStart).toHaveBeenCalledTimes(1);

      const second = naht.erkenneDatei!({ uri: 'file:///2.wav', language: 'de-DE', hinweise: ['zwei'] });
      expect(mockAbort).toHaveBeenCalledTimes(1);
      expect(await first).toBeNull();
      // Synchrones `end` in `abort()` darf keinen verwaisten Abbruch-Timer anlegen.
      expect(jest.getTimerCount()).toBe(0);

      await secondStarted;
      expect(mockStart).toHaveBeenCalledTimes(2);
      expect(mockStart.mock.calls[1][0].audioSource.uri).toBe('file:///2.wav');

      emit('result', { isFinal: true, results: [{ transcript: 'zwei' }] });
      emit('end');
      expect(await second).toEqual(['zwei']);

      // Keine verbliebenen Listener oder Timer am globalen Singleton.
      expect(jest.getTimerCount()).toBe(0);
      expect(mockListeners.get('result')?.size ?? 0).toBe(0);
      expect(mockListeners.get('error')?.size ?? 0).toBe(0);
      expect(mockListeners.get('end')?.size ?? 0).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('ignoriert eine durch neuen Aufruf ueberholte Erlaubnisabfrage', async () => {
    let resolveFirstPerm!: (res: { granted: boolean }) => void;
    let markSecondStarted!: () => void;
    const secondStarted = new Promise<void>((resolve) => {
      markSecondStarted = resolve;
    });
    mockStart.mockImplementationOnce(() => markSecondStarted());
    mockRequestPermissions
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstPerm = resolve;
          })
      )
      .mockResolvedValueOnce({ granted: true });

    const naht = spracherkennung();
    const first = naht.erkenneDatei!({ uri: 'file:///1.wav', language: 'de-DE' });
    const second = naht.erkenneDatei!({ uri: 'file:///2.wav', language: 'de-DE' });

    resolveFirstPerm({ granted: true });
    expect(await first).toBeNull();

    await secondStarted;
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockStart.mock.calls[0][0].audioSource.uri).toBe('file:///2.wav');

    emit('result', { isFinal: true, results: [{ transcript: 'Hallo' }] });
    emit('end');
    expect(await second).toEqual(['Hallo']);
  });

  it('prueft bereitschaft vor requestPermissionsAsync (kein Prompt bei fehlender Sprache)', async () => {
    mockGetSupportedLocales.mockResolvedValueOnce({
      locales: ['de-DE'],
      installedLocales: [],
    });
    const onFehler = jest.fn();

    const naht = spracherkennung();
    const ergebnis = await naht.erkennen!({ language: 'de-DE', onFehler });

    expect(ergebnis).toBeNull();
    expect(onFehler).toHaveBeenCalledWith('sprache-fehlt');
    expect(mockGetSupportedLocales).toHaveBeenCalledTimes(1);
    expect(mockRequestPermissions).not.toHaveBeenCalled();
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('fragt Berechtigung erst nach positiver Bereitschaftspruefung an', async () => {
    mockStart.mockImplementationOnce(() => {
      emit('result', { isFinal: true, results: [{ transcript: 'Hallo' }] });
      emit('end');
    });

    const naht = spracherkennung();
    const ergebnis = await naht.erkennen!({ language: 'de-DE', hinweise: ['Hallo'] });

    expect(ergebnis).toBe('Hallo');
    expect(mockGetSupportedLocales).toHaveBeenCalledTimes(1);
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
    expect(mockGetSupportedLocales.mock.invocationCallOrder[0]).toBeLessThan(
      mockRequestPermissions.mock.invocationCallOrder[0]
    );
  });
});
