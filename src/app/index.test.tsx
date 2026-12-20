import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { LanguagePicker } from '@/components/language-picker';
import DashboardScreen from './index';

const mockPush = jest.fn();
const mockChooseLanguage = jest.fn();
const mockSetReviewSpot = jest.fn();
const mockEnsureLanguages = jest.fn();

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  useFocusEffect: (cb: () => void) => {
    const React = require('react');
    React.useEffect(() => cb(), [cb]);
  },
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('@/hooks/use-catalog-languages', () => ({
  useCatalogLanguages: () => undefined,
}));

jest.mock('@/hooks/use-learner-language', () => ({
  useLearnerLanguage: () => ({
    language: 'th',
    profile: { language: 'th', review: null },
    chooseLanguage: mockChooseLanguage,
  }),
}));

jest.mock('@/hooks/use-next-step', () => ({
  useNextStep: () => null,
}));

jest.mock('@/components/direction-dashboard', () => ({
  useDirectionSummariesFor: () => ({ summaries: null, error: null }),
}));

jest.mock('@/components/feature-legend', () => ({ FeatureLegend: () => null }));
jest.mock('@/components/language-hero', () => ({ LanguageHero: () => null }));
jest.mock('@/components/language-picker', () => ({ LanguagePicker: () => null }));
jest.mock('@/components/screen-scaffold', () => ({
  ScreenScaffold: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/fx', () => ({
  GradientFill: () => null,
  Shine: () => null,
  usePressScale: () => ({ style: {}, onPressIn: jest.fn(), onPressOut: jest.fn() }),
}));
jest.mock('@/lib/content/catalog-languages', () => ({
  ensureLanguages: (...args: unknown[]) => mockEnsureLanguages(...args),
}));
jest.mock('@/lib/content/catalog-state', () => ({
  ...jest.requireActual('@/lib/content/catalog-state'),
  isLanguageLoaded: () => true,
}));
jest.mock('@/lib/profile', () => ({
  setReviewSpot: (...args: unknown[]) => mockSetReviewSpot(...args),
}));
jest.mock('@/lib/stats', () => ({
  loadStreak: async () => 0,
}));
jest.mock('@/lib/storage/migration', () => ({
  migrateStore: async () => undefined,
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

it('wartet in startGoal auf chooseLanguage + setReviewSpot mit mode="path" vor router.push (S-9)', async () => {
  mockPush.mockReset();
  mockEnsureLanguages.mockReset().mockResolvedValue(undefined);
  const langDeferred = deferred<void>();
  const spotDeferred = deferred<unknown>();
  mockChooseLanguage.mockReset().mockReturnValue(langDeferred.promise);
  mockSetReviewSpot.mockReset().mockReturnValue(spotDeferred.promise);

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<DashboardScreen />);
  });
  const picker = renderer.root.findByType(LanguagePicker);
  await act(async () => {
    picker.props.onStart('en_to_es');
    await Promise.resolve();
  });
  expect(mockChooseLanguage).toHaveBeenCalledWith('es');
  expect(mockSetReviewSpot).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();

  await act(async () => {
    langDeferred.resolve();
    await Promise.resolve();
  });
  expect(mockSetReviewSpot).toHaveBeenCalledWith({ direction: 'en_to_es', mode: 'path' });
  expect(mockPush).not.toHaveBeenCalled();

  await act(async () => {
    spotDeferred.resolve(undefined);
    await Promise.resolve();
  });
  expect(mockPush).toHaveBeenCalledWith('/review?direction=en_to_es');
  await act(async () => renderer.unmount());
});
