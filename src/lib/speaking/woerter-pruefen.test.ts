import { pruefeWoerter, satzWoerter } from './woerter-pruefen';

describe('pruefeWoerter Apostrophe & Bindestriche (I-2)', () => {
  it('prueft alle Sub-Tokens bei Apostrophen und Bindestrichen', () => {
    expect(pruefeWoerter("C'est peut-être bon.", ["C'est peut-être bon"], 'fr')).toEqual([
      { wort: "C'est", erkannt: true },
      { wort: 'peut-être', erkannt: true },
      { wort: 'bon', erkannt: true },
    ]);

    expect(pruefeWoerter("C'est bon.", ['Il est bon'], 'fr')).toEqual([
      { wort: "C'est", erkannt: false },
      { wort: 'bon', erkannt: true },
    ]);

    expect(pruefeWoerter('L’eau est froide.', ["l'eau est froide"], 'fr')).toEqual([
      { wort: 'L’eau', erkannt: true },
      { wort: 'est', erkannt: true },
      { wort: 'froide', erkannt: true },
    ]);

    expect(pruefeWoerter("I don't know", ["don't know"], 'en')).toEqual([
      { wort: 'I', erkannt: false },
      { wort: "don't", erkannt: true },
      { wort: 'know', erkannt: true },
    ]);

    expect(pruefeWoerter('Eine E-Mail', ['eine e mail'], 'de')).toEqual([
      { wort: 'Eine', erkannt: true },
      { wort: 'E-Mail', erkannt: true },
    ]);
  });
});

describe('satzWoerter / pruefeWoerter ohne Intl.Segmenter (I-10)', () => {
  const originalSegmenter = (Intl as { Segmenter?: unknown }).Segmenter;

  afterEach(() => {
    Object.defineProperty(Intl, 'Segmenter', {
      configurable: true,
      writable: true,
      value: originalSegmenter,
    });
  });

  it('bewertet Sprachen ohne Wortabstand nicht als Ganzsatz-Einzelwort ohne Segmenter', () => {
    Object.defineProperty(Intl, 'Segmenter', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    expect(satzWoerter('วันนี้ผมไปตลาด', 'th')).toEqual([]);
    expect(satzWoerter('我明天去北京', 'zh')).toEqual([]);
    expect(satzWoerter('今日はいい天気です', 'ja')).toEqual([]);
    expect(pruefeWoerter('วันนี้ผมไปตลาด', ['วันนี้ไปตลาด'], 'th')).toEqual([]);
  });
});
