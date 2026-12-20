import { Alert, Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { translate } from '@/lib/i18n';
import { listLocalBackups, restoreLocalBackup, writeLocalBackup } from '@/lib/local-backup';
import { getReadingAid, resetReadingAidForTests } from '@/lib/reading-aid';
import { AppearanceSection, BackupSection } from './settings-sections';
import { ThemedButton } from './themed-button';

jest.mock('@/lib/local-backup', () => ({
  BEFORE_RESTORE_FILE: 'vor-wiederherstellung.json',
  listLocalBackups: jest.fn(),
  writeLocalBackup: jest.fn(),
  restoreLocalBackup: jest.fn(),
}));

jest.mock('@/lib/backup', () => {
  class MockBackupError extends Error {
    key: string;
    params?: Record<string, string | number>;
    constructor(errorKey: string, errorParams?: Record<string, string | number>) {
      super(errorKey);
      this.key = errorKey;
      this.params = errorParams;
    }
  }
  return {
    BackupError: MockBackupError,
    chooseBackupFile: jest.fn(),
    exportBackup: jest.fn(),
    restoreBackup: jest.fn(),
  };
});

jest.mock('@/lib/storage', () => ({
  isStorageDegraded: async () => false,
}));

describe('BackupSection (S-14, P-17)', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    jest.mocked(listLocalBackups).mockReset().mockResolvedValue([
      { name: 'sicherung-2026-12-19.json', day: '2026-12-19' },
    ]);
    jest.mocked(writeLocalBackup).mockReset();
    jest.mocked(restoreLocalBackup).mockReset().mockResolvedValue({
      cards: 1,
      logEntries: 1,
      profileApplied: true,
      chapters: 0,
      exportedAt: '2026-12-19T10:00:00Z',
    });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    jest.restoreAllMocks();
  });

  it('verhindert doppelten Bestätigungsdialog bei schnellem Doppeltipp auf Wiederherstellen (S-14)', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<BackupSection />);
    });
    const restoreBtn = renderer.root
      .findAllByType(ThemedButton)
      .find((node) => node.props.label.includes('2026'))!;
    await act(async () => {
      void restoreBtn.props.onPress();
      void restoreBtn.props.onPress();
    });
    expect(alertSpy).toHaveBeenCalledTimes(1);

    // Nach Abbrechen ist der Knopf wieder frei.
    const buttons = alertSpy.mock.calls[0][2]!;
    await act(async () => {
      buttons[0].onPress?.();
      await Promise.resolve();
    });
    await act(async () => {
      void restoreBtn.props.onPress();
    });
    expect(alertSpy).toHaveBeenCalledTimes(2);
    await act(async () => renderer.unmount());
  });

  it('zeigt bei writeLocalBackup() === "skipped" keine autoEmpty-Erfolgsmeldung (P-17)', async () => {
    jest.mocked(writeLocalBackup).mockResolvedValue('skipped');
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<BackupSection />);
    });
    const saveBtn = renderer.root
      .findAllByType(ThemedButton)
      .find((node) => node.props.label === translate('en', 'backup.autoNow'))!;
    await act(async () => {
      await saveBtn.props.onPress();
    });
    const json = JSON.stringify(renderer.toJSON());
    expect(json).not.toContain(translate('en', 'backup.autoEmpty'));
    expect(json).toContain(translate('en', 'settings.warningTitle'));
    await act(async () => renderer.unmount());
  });
});

describe('AppearanceSection Lesehilfe', () => {
  afterEach(() => resetReadingAidForTests());

  it('rendert den Lesehilfe-Umschalter und speichert Änderungen', async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<AppearanceSection />);
    });
    const toggle = renderer.root.find(
      (node) => node.props.accessibilityRole === 'switch' && node.props.accessibilityLabel === translate('en', 'readingAid.title')
    );
    expect(toggle.props.accessibilityState).toEqual({ checked: true });
    expect(JSON.stringify(renderer.toJSON())).toContain(translate('en', 'readingAid.summary'));
    await act(async () => {
      toggle.props.onPress();
      await Promise.resolve();
    });
    expect(getReadingAid()).toBe(false);
    await act(async () => renderer.unmount());
  });
});
