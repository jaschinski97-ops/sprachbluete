import { useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useLearnerLanguage } from './use-learner-language';
import { DEFAULT_LANGUAGE } from '@/lib/languages/registry';
import { loadProfile, subscribeProfile } from '@/lib/profile';

let listener: ((profile: { language: string; review: null; conversation: null }) => void) | null = null;
jest.mock('@/lib/profile', () => ({
  loadProfile: jest.fn(),
  setLanguage: jest.fn(),
  subscribeProfile: jest.fn((cb) => {
    listener = cb;
    return () => {
      listener = null;
    };
  }),
}));

it('fängt Fehler beim Laden des Profils ab, ohne Unhandled Rejection zu werfen (S-15)', async () => {
  jest.mocked(loadProfile).mockRejectedValueOnce(new Error('Storage unavailable'));
  const observed: { value: ReturnType<typeof useLearnerLanguage> | null } = { value: null };
  function Probe() {
    const value = useLearnerLanguage();
    useEffect(() => {
      observed.value = value;
    }, [value]);
    return null;
  }
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<Probe />);
  });
  expect(observed.value?.language).toBe(DEFAULT_LANGUAGE);
  expect(observed.value?.profile).toBeNull();
  await act(async () => renderer.unmount());
});

it('übernimmt Profilwechsel über subscribeProfile sofort', async () => {
  jest.mocked(subscribeProfile).mockClear();
  jest.mocked(loadProfile).mockResolvedValueOnce({ language: 'ja', review: null, conversation: null });
  const observed: { value: ReturnType<typeof useLearnerLanguage> | null } = { value: null };
  function Probe() {
    const value = useLearnerLanguage();
    useEffect(() => {
      observed.value = value;
    }, [value]);
    return null;
  }
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<Probe />);
  });
  expect(subscribeProfile).toHaveBeenCalledTimes(1);
  expect(observed.value?.language).toBe('ja');
  await act(async () => {
    listener?.({ language: 'fr', review: null, conversation: null });
  });
  expect(observed.value?.language).toBe('fr');
  await act(async () => renderer.unmount());
  expect(listener).toBeNull();
});
