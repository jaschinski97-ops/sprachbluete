import { useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useLearnerLanguage } from './use-learner-language';
import { DEFAULT_LANGUAGE } from '@/lib/languages/registry';
import { loadProfile } from '@/lib/profile';

jest.mock('@/lib/profile', () => ({
  loadProfile: jest.fn(),
  setLanguage: jest.fn(),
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
