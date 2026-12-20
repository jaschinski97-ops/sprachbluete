import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { runClipBatch } from '@/lib/clips/batch';
import { ContentReport } from './content-report';
import { exportDrafts, studioRequest } from './content-client';

jest.mock('@/lib/api-key', () => ({ loadApiKey: async () => 'test-key' }));
jest.mock('@/lib/providers/settings', () => ({
  defaultVoiceFor: () => 'Kore',
  loadGeneratorSettings: async () => ({
    audio: { provider: 'gemini', model: 'gemini-3.8-flash-tts', voice: 'Kore' },
  }),
}));
jest.mock('@/lib/clips/generator', () => ({
  createClipGenerationClient: () => ({ generate: jest.fn() }),
}));
jest.mock('@/lib/clips/batch', () => ({
  runClipBatch: jest.fn(async () => ({ ok: 1, failed: 0, skipped: 0 })),
}));
jest.mock('./content-client', () => ({
  deleteContent: jest.fn(async () => false),
  exportDrafts: jest.fn(async () => {}),
  studioRequest: jest.fn(),
}));

test('D-1: Neu erzeugen unterstützt alle Lernsprachen (z. B. fr und ja)', async () => {
  jest.mocked(runClipBatch).mockClear();
  jest.mocked(exportDrafts).mockClear();
  jest.mocked(studioRequest).mockResolvedValue({
    stage: { version: 2, entries: [] },
    shipped: { version: 2, entries: [] },
    report: {
      entries: [
        {
          kind: 'audio',
          id: 'fr-clip-1',
          status: 'failed',
          language: 'fr',
          text: 'bonjour',
          clipKind: 'vocab',
          reason: 'Ton-Check fehlgeschlagen',
        },
        {
          kind: 'audio',
          id: 'ja-clip-1',
          status: 'failed',
          language: 'ja',
          text: 'こんにちは',
          clipKind: 'vocab',
          reason: 'Ungeprüft',
        },
      ],
    },
  });

  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<ContentReport revision={0} />);
  });

  const frButton = tree.root.findAllByProps({ accessibilityLabel: 'Neu erzeugen: bonjour' })
    .find((node) => typeof node.props.onPress === 'function')!;
  await act(async () => {
    await frButton.props.onPress();
  });
  expect(runClipBatch).toHaveBeenCalledWith(expect.objectContaining({
    specs: [expect.objectContaining({ language: 'fr', text: 'bonjour' })],
    overwrite: true,
  }));

  const jaButton = tree.root.findAllByProps({ accessibilityLabel: 'Neu erzeugen: こんにちは' })
    .find((node) => typeof node.props.onPress === 'function')!;
  await act(async () => {
    await jaButton.props.onPress();
  });
  expect(runClipBatch).toHaveBeenCalledWith(expect.objectContaining({
    specs: [expect.objectContaining({ language: 'ja', text: 'こんにちは' })],
    overwrite: true,
  }));
  expect(exportDrafts).toHaveBeenCalledTimes(2);
  await act(async () => {
    tree.unmount();
  });
});
