import fs from 'node:fs';
import path from 'node:path';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import DashboardScreen from '@/app/index';
import { LanguagePicker } from '@/components/language-picker';

const mockPush = jest.fn();
const mockChooseLanguage = jest.fn();
const mockSetReviewSpot = jest.fn();
const mockEnsureLanguages = jest.fn();
const mockUseNextStep = jest.fn<unknown, [string | null]>(() => null);
const mockLinkHrefs: string[] = [];

jest.mock('expo-router', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => {
    mockLinkHrefs.push(href);
    return children;
  },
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
  useNextStep: (direction: string | null) => mockUseNextStep(direction),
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

function collectTestFiles(dir: string): string[] {
  const hits: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) hits.push(...collectTestFiles(full));
    else if (/\.(test|spec)\.[cm]?[jt]sx?$/i.test(entry.name)) hits.push(full);
  }
  return hits;
}

it('hält src/app frei von Test- und Spec-Dateien (Expo Router)', () => {
  expect(collectTestFiles(path.resolve(__dirname, '../app'))).toEqual([]);
});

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

it('schließt den Sprachpicker nach chooseGoal auch während profile.review === null', async () => {
  mockEnsureLanguages.mockReset().mockResolvedValue(undefined);
  const langDeferred = deferred<void>();
  mockChooseLanguage.mockReset().mockReturnValue(langDeferred.promise);
  mockSetReviewSpot.mockReset().mockResolvedValue(undefined);
  mockUseNextStep.mockReturnValue(null);

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<DashboardScreen />);
  });
  // Bei profile.review === null startet der Picker offen.
  const picker = renderer.root.findByType(LanguagePicker);
  await act(async () => {
    picker.props.onSelect('en_to_es');
    await Promise.resolve();
  });
  expect(renderer.root.findAllByType(LanguagePicker)).toHaveLength(0);
  await act(async () => {
    langDeferred.resolve();
    await Promise.resolve();
  });
  expect(renderer.root.findAllByType(LanguagePicker)).toHaveLength(0);
  await act(async () => renderer.unmount());
});

it('führt nach Abschluss aller Kapitel auf mode=heute statt mode=path', async () => {
  mockLinkHrefs.length = 0;
  mockUseNextStep.mockReturnValue({
    direction: 'en_to_th',
    next: null,
    recheck: null,
  });

  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<DashboardScreen />);
  });
  expect(mockLinkHrefs.some((href) => href.endsWith('&mode=heute'))).toBe(true);
  mockUseNextStep.mockReturnValue(null);
  await act(async () => renderer.unmount());
});
