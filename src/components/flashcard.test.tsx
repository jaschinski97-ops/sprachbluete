import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Flashcard } from './flashcard';
import { TermWord } from './term-word';
import type { VocabEntry } from '@/data/vocab-types';
import { translate } from '@/lib/i18n';
import { resetReadingAidForTests } from '@/lib/reading-aid';

jest.mock('@/lib/audio', () => ({
  playPronunciationWithStatus: jest.fn(async () => ({ kind: 'tts', label: 'audio.sourceTts' })),
}));
jest.mock('./vocab-image', () => ({ VocabImageView: () => null }));
jest.mock('./verification-badge', () => ({ VerificationBadge: () => null }));

const jaEntry: VocabEntry = {
  id: 'ja-taberu',
  language: 'ja',
  term: '食べる',
  kana: 'たべる',
  romanization: 'taberu',
  german: 'essen',
  translations: { de: 'essen', en: 'eat' },
  partOfSpeech: 'verb',
  register: 'neutral',
  isConcrete: true,
  sourceVerified: false,
  syllables: [],
  generatedAt: 1,
};

const thEntry: VocabEntry = {
  id: 'th-sawadee',
  language: 'th',
  term: 'สวัสดี',
  romanization: 'sà-wàt-dii',
  german: 'Hallo',
  translations: { de: 'Hallo', en: 'hello' },
  partOfSpeech: 'interjection',
  register: 'formal',
  isConcrete: false,
  sourceVerified: false,
  syllables: [
    { roman: 'sà', tone: 'low' },
    { roman: 'wàt', tone: 'low' },
    { roman: 'dii', tone: 'mid' },
  ],
  generatedAt: 1,
};

function textsOf(tree: ReactTestRenderer): string[] {
  const result: string[] = [];
  tree.root.findAll((node) => typeof node.props.children === 'string').forEach((node) => {
    result.push(node.props.children as string);
  });
  return result;
}

afterEach(() => {
  resetReadingAidForTests();
});

describe('Flashcard & TermWord reading aid', () => {
  it('renders Japanese kana and romaji on two vertical lines and toggles them via useReadingAid', async () => {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<Flashcard entry={jaEntry} direction="ja_to_de" revealed={false} />);
    });
    const frontTexts = textsOf(tree);
    expect(frontTexts).toContain('たべる');
    expect(frontTexts).toContain('taberu');
    expect(frontTexts.join('|')).not.toContain('たべる · taberu');

    const hideLabel = translate('en', 'readingAid.hide');
    const toggle = tree.root.findAll((n) => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === hideLabel)[0];
    expect(toggle).toBeTruthy();
    await act(async () => {
      toggle.props.onPress();
    });
    expect(textsOf(tree)).not.toContain('たべる');
    expect(textsOf(tree)).not.toContain('taberu');
    await act(async () => tree.unmount());
  });

  it('renders Japanese kana and romaji vertically in TermWord and hides Thai/Japanese reading aid when disabled', async () => {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<TermWord entry={jaEntry} />);
    });
    expect(textsOf(tree)).toContain('たべる');
    expect(textsOf(tree)).toContain('taberu');
    expect(textsOf(tree).join('|')).not.toContain('たべる · taberu');
    await act(async () => tree.unmount());

    await act(async () => {
      tree = create(<Flashcard entry={thEntry} direction="th_to_de" revealed />);
    });
    expect(textsOf(tree)).toContain('sà');
    const hideLabel = translate('en', 'readingAid.hide');
    const toggle = tree.root.findAll((n) => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === hideLabel)[0];
    await act(async () => {
      toggle.props.onPress();
    });
    expect(textsOf(tree)).toContain('สวัสดี');
    expect(textsOf(tree)).not.toContain('sà');
    await act(async () => tree.unmount());
  });
});
