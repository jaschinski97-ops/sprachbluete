import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { LearningStagePicker } from './learning-stage-picker';
import { VocabImageView } from './vocab-image';
import { VerificationBadge } from './verification-badge';
import { ThaiPalette } from './character-palette';
import type { VocabEntry } from '@/data/vocab-types';

jest.mock('expo-image', () => ({
  Image: (props: Record<string, unknown>) => {
    const React = require('react');
    const { View } = require('react-native');
    return React.createElement(View, props);
  },
}));

jest.mock('@/lib/repository', () => ({
  loadVocabImageUri: async () => 'file:///apple.webp',
}));

const sampleEntry: VocabEntry = {
  id: 'apple',
  language: 'es',
  term: 'manzana',
  romanization: 'man-za-na',
  syllables: [],
  german: 'Apfel',
  translations: { en: 'apple' },
  isConcrete: true,
  sourceVerified: false,
  partOfSpeech: 'noun',
  register: 'neutral',
  verificationNote: undefined,
};

describe('UI a11y & i18n (S-17)', () => {
  it('LearningStagePicker nutzt accessibilityState.checked statt selected für radio', async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<LearningStagePicker value="experienced" onChange={jest.fn()} />);
    });
    const radios = renderer.root.findAll(
      (node) => node.props.accessibilityRole === 'radio' && typeof node.props.onPress === 'function'
    );
    expect(radios).toHaveLength(3);
    expect(radios[0].props.accessibilityState).toEqual({ checked: false, disabled: false });
    expect(radios[1].props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(radios[2].props.accessibilityState).toEqual({ checked: false, disabled: false });
    await act(async () => renderer.unmount());
  });

  it('VocabImageView nutzt lokalisierte Bedeutung statt hartcodiertem "Bild zu ..."', async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<VocabImageView entry={sampleEntry} />);
    });
    const json = JSON.stringify(renderer.toJSON());
    expect(json).not.toContain('Bild zu');
    expect(json).toContain('apple');
    await act(async () => renderer.unmount());
  });

  it('VerificationBadge nutzt auf nicht-deutscher Oberfläche keinen deutschen Harttext', async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<VerificationBadge entry={sampleEntry} />);
    });
    const json = JSON.stringify(renderer.toJSON());
    expect(json).not.toContain('Bedeutung nicht quellengeprüft');
    expect(json).toContain('Meaning not source-verified');
    expect(json).toContain('Show source verification note');
    const toggle = renderer.root.find(
      (node) => node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function'
    );
    await act(async () => {
      toggle.props.onPress();
    });
    expect(JSON.stringify(renderer.toJSON())).toContain('No further note recorded.');
    await act(async () => renderer.unmount());
  });

  it('ThaiPalette nutzt Wörterbuchschlüssel für Vokal- und Tonzeichen-Labels', async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<ThaiPalette onInsert={jest.fn()} />);
    });
    const radios = renderer.root.findAll(
      (node) => node.props.accessibilityRole === 'radio' && typeof node.props.onPress === 'function'
    );
    await act(async () => {
      radios[1].props.onPress();
    });
    const vowelsJson = JSON.stringify(renderer.toJSON());
    expect(vowelsJson).not.toContain('Vokalzeichen');
    expect(vowelsJson).toContain('Vowel signs');

    await act(async () => {
      radios[2].props.onPress();
    });
    const tonesJson = JSON.stringify(renderer.toJSON());
    expect(tonesJson).not.toContain('Tonzeichen');
    expect(tonesJson).toContain('Tone marks');
    await act(async () => renderer.unmount());
  });
});
