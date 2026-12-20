import { type ConversationSituation } from './conversation/types';
import { VOCABULARY_TH } from '@/test-fixtures/legacy-vocabulary';

import {
  lesestoffeFuerRichtung,
  poolWoerterDerSzene,
  tokenisiereFuerAntippen,
  verstaendnisFragen,
} from './reading-texts';

const T0 = Date.UTC(2026, 8, 13, 10);

function szene(overrides: Partial<ConversationSituation> = {}): ConversationSituation {
  return {
    id: 'szene-test',
    level: 'A1',
    topic: 'greeting',
    direction: 'de_to_th',
    title: 'Testszene',
    setting: 'Eine Szene.',
    scriptTurns: [
      { speaker: 'partner', thai: 'สวัสดีครับ', roman: 'sà-wàt-dii kráp', german: 'Hallo!' },
      { speaker: 'learner', thai: 'สวัสดีค่ะ ผมชอบกาแฟ', roman: '', german: 'Hallo, ich mag Kaffee.' },
      { speaker: 'partner', thai: 'อาหาร ดี', roman: '', german: 'Das Essen ist gut.' },
      { speaker: 'learner', thai: 'ขอบคุณครับ', roman: '', german: 'Danke.' },
    ],
    corrections: [],
    generatedAt: T0,
    modelUsed: 'test',
    ...overrides,
  };
}

describe('tokenisiereFuerAntippen — Wörter antippen', () => {
  it('findet Thai-Bestandswörter als längste Übereinstimmung', () => {
    const tokens = tokenisiereFuerAntippen('ผมชอบกาแฟ', VOCABULARY_TH, false);
    const gefundene = tokens.filter((t) => t.entry).map((t) => t.text);
    expect(gefundene.length).toBeGreaterThanOrEqual(2);
    // Zusammengesetzt ergibt die Token wieder den Ausgangstext.
    expect(tokens.map((t) => t.text).join('')).toBe('ผมชอบกาแฟ');
  });

  it('lässt Nicht-Bestand als unangetasteten Rest stehen', () => {
    const tokens = tokenisiereFuerAntippen('xyzq', VOCABULARY_TH, false);
    expect(tokens).toEqual([{ text: 'xyzq' }]);
  });

  it('markiert keine Teilwörter mitten in Thai-Namen oder anderen Wörtern', () => {
    const pool = [
      { id: 'weben', term: 'ทอ', romanization: 'thɔɔ', german: 'weben' },
      { id: 'topf', term: 'ไห', romanization: 'hǎi', german: 'Tontopf' },
      { id: 'name', term: 'ทอม', romanization: 'Thɔɔm', german: 'Tom' },
    ] as never[];
    const tokens = tokenisiereFuerAntippen('ผมชื่อทอมครับ คุณมาจากประเทศไหนคะ', pool, false);
    expect(tokens.map((token) => token.text).join('')).toBe('ผมชื่อทอมครับ คุณมาจากประเทศไหนคะ');
    expect(tokens.filter((token) => token.entry).map((token) => token.entry!.id)).toEqual(['name']);
  });

  it('matcht lateinische Wörter wortweise und ohne Groß-/Kleinschreibung', () => {
    const pool = [
      { id: 'a', term: 'coffee', romanization: '', german: 'Kaffee' },
    ] as never[];
    const tokens = tokenisiereFuerAntippen('One Coffee, please.', pool, true);
    const tippbar = tokens.filter((t) => t.entry);
    expect(tippbar).toHaveLength(1);
    expect(tippbar[0].text.startsWith('Coffee')).toBe(true);
  });

  it('trennt Apostrophe in tokenisiereFuerAntippen und poolWoerterDerSzene konsistent (L-5)', () => {
    const pool = [
      { id: 'eau', term: 'eau', language: 'fr', romanization: '', german: 'Wasser', partOfSpeech: 'noun', syllables: [] },
    ] as never[];
    const text = "l'eau, d’eau, cʼeau";
    const tokens = tokenisiereFuerAntippen(text, pool, true);
    expect(tokens.map((token) => token.text).join('')).toBe(text);
    expect(tokens.filter((token) => token.entry?.id === 'eau')).toHaveLength(3);
    const situation = szene({
      direction: 'de_to_fr' as never,
      scriptTurns: [{ speaker: 'learner', thai: text, roman: '', german: 'Wasser' }],
    });
    expect(poolWoerterDerSzene(situation, pool, true).map((entry) => entry.id)).toEqual(['eau']);
  });

  it('zeigt für Japanisch Kana und Romaji über readingOf (L-13)', () => {
    const ja = { id: 'taberu', term: '食べる', kana: 'たべる', romanization: 'taberu', language: 'ja', german: 'essen', partOfSpeech: 'verb', syllables: [] } as never;
    const tokens = tokenisiereFuerAntippen('食べる', [ja], false);
    expect(tokens.find((token) => token.entry)?.entry?.roman).toBe('たべる · taberu');
    const latinTokens = tokenisiereFuerAntippen('食べる', [ja], true);
    expect(latinTokens.find((token) => token.entry)?.entry?.roman).toBe('たべる · taberu');
  });

  it('übergibt die Quellsprache an Intl.Segmenter statt fest "th"', () => {
    if (typeof Intl.Segmenter !== 'function') return;
    const original = Intl.Segmenter;
    const locales: string[] = [];
    const SpySegmenter = function (this: unknown, locale?: string | string[], options?: Intl.SegmenterOptions) {
      locales.push(String(locale));
      return new original(locale, options);
    } as unknown as typeof Intl.Segmenter;
    (Intl as { Segmenter: typeof Intl.Segmenter }).Segmenter = SpySegmenter;
    try {
      const zh = { id: 'zh-ni-hao', term: '你好', romanization: 'nǐ hǎo', language: 'zh', german: 'hallo', partOfSpeech: 'expression', syllables: [] } as never;
      const ja = { id: 'ja-mizu', term: '水', kana: 'みず', romanization: 'mizu', language: 'ja', german: 'Wasser', partOfSpeech: 'noun', syllables: [] } as never;
      jest.isolateModules(() => {
        const fresh = require('./reading-texts') as typeof import('./reading-texts');
        fresh.tokenisiereFuerAntippen('你好世界', [zh], false);
        fresh.tokenisiereFuerAntippen('水を飲む', [ja], false, 'de', 'ja');
      });
      expect(locales).toContain('zh');
      expect(locales).toContain('ja');
      expect(locales).not.toContain('th');
    } finally {
      (Intl as { Segmenter: typeof Intl.Segmenter }).Segmenter = original;
    }
  });
});

describe('verstaendnisFragen — mechanisch aus der Szene', () => {
  it('stellt Bedeutungs- und Sprecherfragen mit richtiger Lösung', () => {
    const probe = szene();
    const fragen = verstaendnisFragen(probe, 7);
    expect(fragen.length).toBeGreaterThan(0);
    const zeilenMitBedeutung = new Map(probe.scriptTurns.map((t) => [t.thai, t.german]));
    for (const frage of fragen) {
      if (frage.art === 'bedeutung') {
        expect(new Set(frage.optionen).size).toBe(frage.optionen.length);
        // Die richtige Option ist die Thai-Zeile mit exactly dieser Bedeutung.
        expect(zeilenMitBedeutung.get(frage.optionen[frage.correctIndex])).toBe(frage.frage);
      } else {
        // Sprecher-Frage: Zeile gehört zu „Du" (0) oder „Gegenüber" (1).
        expect([0, 1]).toContain(frage.correctIndex);
      }
    }
  });

  it('liefert nichts für zu dünne Szenen', () => {
    const basis = szene();
    const duenn = szene({ scriptTurns: [basis.scriptTurns[0]] });
    expect(verstaendnisFragen(duenn, 7)).toEqual([]);
  });

  it('dedupliziert identische Zeilen in den Antwortoptionen (L-15)', () => {
    const doppelt = szene({
      scriptTurns: [
        { speaker: 'partner', thai: 'Ja', roman: '', german: 'Ja' },
        { speaker: 'learner', thai: 'Ja', roman: '', german: 'Ja' },
        { speaker: 'partner', thai: 'Nein', roman: '', german: 'Nein' },
        { speaker: 'learner', thai: 'Danke', roman: '', german: 'Danke' },
      ],
    });
    const fragen = verstaendnisFragen(doppelt, 7, 4);
    for (const frage of fragen.filter((item) => item.art === 'bedeutung')) {
      expect(new Set(frage.optionen).size).toBe(frage.optionen.length);
    }
  });
});

describe('lesestoffeFuerRichtung — Freischaltung am Wortschatzstand', () => {
  const cards = (begonnene: string[]) =>
    VOCABULARY_TH.map((entry, i) => ({
      vocabId: entry.id,
      state: i < begonnene.length ? 'review' : 'new',
    })) as never[];

  it('sperrt Szenen unterhalb der Level-Schwelle und nennt den Stand', () => {
    const szene1 = szene();
    const stoffe = lesestoffeFuerRichtung({
      direction: 'de_to_th',
      situationen: [szene1],
      pool: VOCABULARY_TH,
      cards: cards([]),
      latin: false,
    });
    expect(stoffe[0].offen).toBe(false);
    expect(stoffe[0].schwellwert).toBe(20);
    expect(stoffe[0].bekannt).toBe(0);
  });

  it('öffnet die Szene, wenn ihre eigenen Pool-Wörter begonnen sind', () => {
    const stoffe = lesestoffeFuerRichtung({
      direction: 'de_to_th',
      situationen: [szene()],
      pool: VOCABULARY_TH,
      cards: cards(VOCABULARY_TH.map((e) => e.id)),
      latin: false,
    });
    // Kriterium: min(Level-Schwelle, Szenen-Wortschatz) begonnen — mit allen
    // Karten begonnen ist jedes Kriterium erfüllt.
    expect(stoffe[0].offen).toBe(true);
    expect(stoffe[0].bekannt).toBe(stoffe[0].poolWoerter);
  });

  it('öffnet am GESAMTEN Kartenstand, auch wenn kein Szenenwort dabei ist', () => {
    // Vorher zählten nur Szenenwörter — die kamen in der Kartenreihenfolge
    // kaum vor, die Texte blieben gesperrt (Testrunde 26.09.).
    const szene1 = szene();
    const szenenIds = new Set(
      lesestoffeFuerRichtung({ direction: 'de_to_th', situationen: [szene1], pool: VOCABULARY_TH, cards: [], latin: false })
        && VOCABULARY_TH.filter((e) => szene1.scriptTurns.some((t) => t.thai.includes(e.term))).map((e) => e.id)
    );
    const fremde = VOCABULARY_TH.filter((e) => !szenenIds.has(e.id)).slice(0, 20);
    expect(fremde).toHaveLength(20);
    const karten = fremde.map((e) => ({ vocabId: e.id, state: 'review' })) as never[];
    const stoffe = lesestoffeFuerRichtung({ direction: 'de_to_th', situationen: [szene1], pool: VOCABULARY_TH, cards: karten, latin: false });
    expect(stoffe[0].bekannt).toBe(0);
    expect(stoffe[0].gesamtBegonnen).toBe(20);
    expect(stoffe[0].offen).toBe(true);
  });

  it('zeigt angetippte Wörter in der Bedeutungssprache statt fest Deutsch', () => {
    const wort = { ...VOCABULARY_TH[0], translations: { en: 'english meaning' } } as (typeof VOCABULARY_TH)[number];
    const tokens = tokenisiereFuerAntippen(wort.term, [wort], false, 'en');
    expect(tokens[0].entry?.german).toBe('english meaning');
  });

  it('filtert nach Richtung und sortiert offene zuerst', () => {
    const fremd = szene({ id: 'fremd', direction: 'th_to_de', title: 'Fremd' });
    const offen = szene({ id: 'offen', title: 'Offen' });
    const stoffe = lesestoffeFuerRichtung({
      direction: 'de_to_th',
      situationen: [fremd, offen],
      pool: VOCABULARY_TH,
      cards: cards(VOCABULARY_TH.map((e) => e.id)),
      latin: false,
    });
    expect(stoffe).toHaveLength(1);
    expect(stoffe[0].situation.id).toBe('offen');
    expect(stoffe[0].offen).toBe(true);
  });
});
