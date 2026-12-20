import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ChapterGrammarRunner } from './chapter-grammar-runner';
import { DrillRunner } from './drill-runner';
import { ThemedButton } from './themed-button';
import type { ConversationSituation } from '@/lib/conversation/types';
import { buildDrillSession, type DrillSession } from '@/lib/drills/session';
import type { DrillQuestion } from '@/lib/drills/types';
import { translate } from '@/lib/i18n';

jest.mock('@/lib/drills/session', () => ({
  buildDrillSession: jest.fn(),
  scoreAnswers: () => ({ correct: 0, total: 0 }),
}));
jest.mock('@/lib/audio', () => ({
  hasPronunciationClip: () => true,
  isLanguageAvailable: async () => true,
  playPronunciationWithStatus: async () => ({ kind: 'tts', label: 'audio.systemVoice' }),
  stopPronunciation: async () => {},
}));
jest.mock('@/lib/review-log', () => ({
  recordDrill: async () => {},
}));
jest.mock('@/lib/word-practice', () => ({
  recordWordPractice: async () => {},
}));
jest.mock('@/data/active-vocabulary', () => ({
  ...jest.requireActual('@/data/active-vocabulary'),
  activeVocabularyFor: () => [
    {
      id: 'de-haus',
      term: 'Haus',
      german: 'Haus',
      language: 'de',
      romanization: 'Haus',
      partOfSpeech: 'noun',
      register: 'neutral',
      isConcrete: true,
      sourceVerified: false,
      syllables: [],
      generatedAt: 1,
      translations: { de: 'Haus', en: 'house' },
      germanNoun: { article: 'das', plural: 'Häuser' },
    },
  ],
}));

function fakeQuestion(id: string): DrillQuestion {
  return {
    id,
    vocabId: id,
    prompt: 'Welcher Artikel?',
    visible: 'Haus',
    options: ['der', 'die', 'das'],
    correctIndex: 2,
    solution: 'das Haus',
    explanation: 'Regel',
    speak: false,
  } as unknown as DrillQuestion;
}

function fakeSession(count: number): DrillSession {
  return {
    drill: 'article',
    questions: Array.from({ length: count }, (_, i) => fakeQuestion(`q-${i}`)),
    available: count,
  };
}

function makeSituation(overrides: Partial<ConversationSituation> = {}): ConversationSituation {
  return {
    id: 'sit-de-1',
    direction: 'th_to_de',
    topic: 'home',
    level: 'B1',
    title: 'Wohnen',
    setting: 'Haus',
    scriptTurns: [
      { speaker: 'partner', thai: 'Das Haus ist groß.', roman: '', german: 'Das Haus ist groß.' },
      { speaker: 'learner', thai: 'Danke.', roman: '', german: 'Danke.' },
    ],
    corrections: [{ issue: 'Artikel', explanation: 'Nomen mit Artikel lernen.' }],
    generatedAt: 1,
    modelUsed: 'test',
    ...overrides,
  };
}

const nextButton = (renderer: ReactTestRenderer) =>
  renderer.root.findAllByType(ThemedButton).find((n) => n.props.label === translate('en', 'common.next'))!;

beforeEach(() => jest.clearAllMocks());

describe('ChapterGrammarRunner & DrillRunner chapter scoping', () => {
  it('reicht vocabIds und Stufe des Kapitels an buildDrillSession durch und nutzt sie bei genügend Treffern', async () => {
    jest.mocked(buildDrillSession).mockResolvedValueOnce(fakeSession(4));
    const situation = makeSituation({ vocabIds: ['w1', 'w2', 'w3', 'w4'] });

    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <ChapterGrammarRunner situation={situation} direction="en_to_de" drill="article" onExit={() => {}} />
      );
    });
    await act(async () => { nextButton(renderer).props.onPress(); });

    expect(buildDrillSession).toHaveBeenCalledTimes(1);
    const call = jest.mocked(buildDrillSession).mock.calls[0][0];
    expect(call.stage).toBe('experienced');
    expect([...(call.onlyVocabIds ?? [])]).toEqual(['w1', 'w2', 'w3', 'w4']);
    await act(async () => renderer.unmount());
  });

  it('fällt von Kapitel+Stufe erst auf Stufe und dann auf ungefiltert zurück, wenn der Pool zu klein ist', async () => {
    jest.mocked(buildDrillSession)
      .mockResolvedValueOnce(fakeSession(1)) // Kapitel + Stufe zu klein
      .mockResolvedValueOnce(fakeSession(2)) // Nur Stufe auch zu klein
      .mockResolvedValueOnce(fakeSession(6)); // Ungefiltert reicht

    const situation = makeSituation({ level: 'C1', vocabIds: ['w1'] });

    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <ChapterGrammarRunner situation={situation} direction="en_to_de" drill="article" onExit={() => {}} />
      );
    });
    await act(async () => { nextButton(renderer).props.onPress(); });

    expect(buildDrillSession).toHaveBeenCalledTimes(3);
    expect(jest.mocked(buildDrillSession).mock.calls[0][0].stage).toBe('pro');
    expect([...(jest.mocked(buildDrillSession).mock.calls[0][0].onlyVocabIds ?? [])]).toEqual(['w1']);
    expect(jest.mocked(buildDrillSession).mock.calls[1][0].stage).toBe('pro');
    expect(jest.mocked(buildDrillSession).mock.calls[1][0].onlyVocabIds).toBeUndefined();
    expect(jest.mocked(buildDrillSession).mock.calls[2][0].stage).toBeUndefined();
    expect(jest.mocked(buildDrillSession).mock.calls[2][0].onlyVocabIds).toBeUndefined();
    expect(JSON.stringify(renderer.toJSON())).toContain('Haus');
    await act(async () => renderer.unmount());
  });

  it('leitet Wort-IDs aus den Dialogzeilen ab, wenn situation.vocabIds fehlt', async () => {
    jest.mocked(buildDrillSession).mockResolvedValueOnce(fakeSession(4));
    const situation = makeSituation({ level: 'A1', vocabIds: undefined });

    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <ChapterGrammarRunner situation={situation} direction="en_to_de" drill="article" onExit={() => {}} />
      );
    });
    await act(async () => { nextButton(renderer).props.onPress(); });

    expect(buildDrillSession).toHaveBeenCalledTimes(1);
    const call = jest.mocked(buildDrillSession).mock.calls[0][0];
    expect(call.stage).toBe('beginner');
    expect([...(call.onlyVocabIds ?? [])]).toEqual(['de-haus']);
    await act(async () => renderer.unmount());
  });

  it('löst ohne onlyVocabIds keinen Fallback auf ungefiltert aus', async () => {
    jest.mocked(buildDrillSession).mockResolvedValueOnce(fakeSession(1));

    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <DrillRunner drill="article" language="de" direction="en_to_de" stage="pro" onExit={() => {}} />
      );
    });

    expect(buildDrillSession).toHaveBeenCalledTimes(1);
    expect(jest.mocked(buildDrillSession).mock.calls[0][0].stage).toBe('pro');
    await act(async () => renderer.unmount());
  });
});
