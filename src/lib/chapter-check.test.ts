import type { VocabEntry } from '@/data/vocab-types';

import { buildChapterCheck, checkPassed, writeQuestionSolution, type CheckQuestion } from './chapter-check';
import type { ConversationSituation } from './conversation/types';
import type { LearningChapter } from './learning-path';

function vocab(id: string, term: string, german: string, language: VocabEntry['language'], romanization: string, kana?: string): VocabEntry {
  return {
    id,
    term,
    german,
    language,
    romanization,
    kana,
    partOfSpeech: 'noun',
    register: 'neutral',
    isConcrete: true,
    sourceVerified: false,
    syllables: [],
    generatedAt: 1,
    translations: { de: german, en: `${german}-en` },
  };
}

function makeChapter(language: VocabEntry['language'], vocabulary: VocabEntry[]): LearningChapter {
  const situation: ConversationSituation = {
    id: `sit-${language}`,
    direction: language === 'de' ? 'th_to_de' : (`de_to_${language}` as ConversationSituation['direction']),
    topic: 'greeting',
    level: 'A1',
    title: 'Begrüßung',
    setting: 'Cafe',
    scriptTurns: [
      { speaker: 'partner', thai: 'สวัสดี', roman: 'sa-wat-dee', german: 'Hallo' },
      { speaker: 'learner', thai: 'ขอบคุณ', roman: 'khop-khun', german: 'Danke' },
      { speaker: 'partner', thai: 'ลาก่อน', roman: 'laa-gon', german: 'Tschüss' },
      { speaker: 'learner', thai: 'ใช่', roman: 'chai', german: 'Ja' },
    ],
    corrections: [],
    generatedAt: 1,
    modelUsed: 'test',
  };
  return { id: situation.id, situation, vocabulary };
}

describe('buildChapterCheck / writeQuestionSolution', () => {
  it('leakt keine Lesehilfe auf dem Prompt von Schreibfragen, liefert aber solutionRoman für die Auswertung', () => {
    const words = [
      vocab('th1', 'ข้าว', 'Reis', 'th', 'khao'),
      vocab('th2', 'น้ำ', 'Wasser', 'th', 'nam'),
      vocab('th3', 'ชา', 'Tee', 'th', 'cha'),
      vocab('th4', 'นม', 'Milch', 'th', 'nom'),
      vocab('th5', 'ไก่', 'Huhn', 'th', 'gai'),
    ];
    const chapter = makeChapter('th', words);
    const questions = buildChapterCheck(chapter, 'de_to_th', 'de', 42, words);

    const writeQuestions = questions.filter((q) => q.kind === 'write');
    expect(writeQuestions).toHaveLength(2);
    for (const q of writeQuestions) {
      expect(q.roman).toBeUndefined();
      expect(q.solutionRoman).toBeTruthy();
      expect(writeQuestionSolution(q, true)).toContain(q.solutionRoman!);
      expect(writeQuestionSolution(q, false)).not.toContain(q.solutionRoman!);
    }

    const wordQuestions = questions.filter((q) => q.kind === 'word');
    expect(wordQuestions.length).toBe(3);
    for (const q of wordQuestions) {
      expect(q.roman).toBeTruthy();
    }
  });

  it('unterdrückt identische Umschrift auf Satzfragen und prüft writeQuestionSolution auch bei separater solutionRoman', () => {
    const words = [
      vocab('ja1', '食べる', 'essen', 'ja', 'taberu', 'たべる'),
      vocab('ja2', '飲む', 'trinken', 'ja', 'nomu', 'のむ'),
      vocab('ja3', '行く', 'gehen', 'ja', 'iku', 'いく'),
      vocab('ja4', '来る', 'kommen', 'ja', 'kuru', 'くる'),
      vocab('ja5', '見る', 'sehen', 'ja', 'miru', 'みる'),
    ];
    const chapter = makeChapter('ja', words);
    chapter.situation.scriptTurns = [
      { speaker: 'partner', thai: '食べる', roman: '食べる', german: 'essen' },
      { speaker: 'learner', thai: '飲む', roman: '飲む', german: 'trinken' },
      { speaker: 'partner', thai: '行く', roman: '行く', german: 'gehen' },
    ];
    const questions = buildChapterCheck(chapter, 'de_to_ja', 'de', 7, words);
    for (const q of questions.filter((entry) => entry.kind === 'sentence')) {
      expect(q.roman).toBeUndefined();
    }

    const synthetic: CheckQuestion = {
      id: 't:x',
      kind: 'write',
      vocabId: 'x',
      prompt: 'Reis',
      options: [],
      correctIndex: -1,
      writing: {
        id: 'writing:de_to_th:x',
        vocabId: 'x',
        direction: 'de_to_th',
        language: 'th',
        shown: 'Reis',
        shownHint: null,
        targets: ['ข้าว'],
        solution: 'ข้าว',
        extras: [],
      },
      solutionRoman: 'khao',
    };
    expect(writeQuestionSolution(synthetic, true)).toBe('ข้าว · khao');
    expect(writeQuestionSolution(synthetic, false)).toBe('ข้าว');
  });

  it('wertet Bestehen ab CHECK_PASS (80 %)', () => {
    expect(checkPassed(4, 5)).toBe(true);
    expect(checkPassed(3, 5)).toBe(false);
    expect(checkPassed(0, 0)).toBe(false);
  });
});
