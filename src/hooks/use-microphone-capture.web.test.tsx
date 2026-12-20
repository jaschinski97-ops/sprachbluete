import { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import type { MicrophoneCaptureController } from '@/lib/speaking/microphone-capture';

import { useMicrophoneCapture } from './use-microphone-capture.web';

const mockGetUserMedia = jest.fn();
const mockTrackStop = jest.fn();
const mockContextClose = jest.fn<Promise<void>, []>();
let latestProcessor: FakeScriptProcessor | null = null;
let current: MicrophoneCaptureController | null = null;

class FakeNode {
  connect = jest.fn();
  disconnect = jest.fn();
}

class FakeScriptProcessor extends FakeNode {
  onaudioprocess: ((event: AudioProcessingEvent) => void) | null = null;
}

class FakeAudioContext {
  sampleRate = 16_000;
  destination = new FakeNode();
  audioWorklet: { addModule: jest.Mock } | undefined = undefined;

  resume = jest.fn(async () => {});
  close = mockContextClose;
  createMediaStreamSource = jest.fn(() => new FakeNode());
  createGain = jest.fn(() => Object.assign(new FakeNode(), { gain: { value: 1 } }));
  createScriptProcessor = jest.fn(() => {
    latestProcessor = new FakeScriptProcessor();
    return latestProcessor;
  });
}

function Harness() {
  const value = useMicrophoneCapture({ maxDurationMs: 4_000 });
  useEffect(() => {
    current = value;
  });
  return null;
}

function controller(): MicrophoneCaptureController {
  if (!current) throw new Error('Web-Capture-Hook wurde noch nicht gerendert.');
  return current;
}

describe('Web-Mikrofon-Lebenszyklus', () => {
  let windowDescriptor: PropertyDescriptor | undefined;
  let navigatorDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    current = null;
    latestProcessor = null;
    mockGetUserMedia.mockReset().mockResolvedValue({
      getTracks: () => [{ stop: mockTrackStop }],
    });
    mockTrackStop.mockReset();
    mockContextClose.mockReset().mockResolvedValue(undefined);

    windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
    navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { AudioContext: FakeAudioContext },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getUserMedia: mockGetUserMedia } },
    });
  });

  afterEach(() => {
    if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor);
    else delete (globalThis as { window?: unknown }).window;
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
    else delete (globalThis as { navigator?: unknown }).navigator;
  });

  it('ruft getUserMedia erst nach dem ausdruecklichen Start auf und gibt alles frei', async () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<Harness />);
    });
    expect(mockGetUserMedia).not.toHaveBeenCalled();

    await act(async () => {
      await controller().start();
    });
    expect(mockGetUserMedia).toHaveBeenCalledWith({
      audio: {
        channelCount: { ideal: 1 },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    expect(controller().isRecording).toBe(true);

    await act(async () => {
      latestProcessor?.onaudioprocess?.({
        inputBuffer: {
          sampleRate: 16_000,
          getChannelData: () => new Float32Array([0.5, -0.5, 0.25, -0.25]),
        },
      } as unknown as AudioProcessingEvent);
      await controller().stop();
    });

    expect(Array.from(controller().lastCapture?.samples ?? [])).toEqual([0.5, -0.5, 0.25, -0.25]);
    expect(mockTrackStop).toHaveBeenCalled();
    expect(mockContextClose).toHaveBeenCalled();

    await act(async () => {
      renderer.unmount();
    });
  });

  it('meldet eine verweigerte Browserfreigabe und startet keine Aufnahme', async () => {
    mockGetUserMedia.mockRejectedValue(new DOMException('verweigert', 'NotAllowedError'));
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<Harness />);
    });

    let started = true;
    await act(async () => {
      started = await controller().start();
    });
    expect(started).toBe(false);
    expect(controller().error?.code).toBe('permission-denied');
    expect(mockContextClose).toHaveBeenCalled();

    await act(async () => {
      renderer.unmount();
    });
  });

  it('S-7: ein nach Abbruch aufgeloestes createWorkletNode ueberschreibt den neuen Stream nicht', async () => {
    let resolveAddModule!: () => void;
    const track1Stop = jest.fn();
    const track2Stop = jest.fn();
    const ctx1Close = jest.fn(async () => {});
    const ctx2Close = jest.fn(async () => {});
    const createdContexts: { close: jest.Mock; audioWorklet?: { addModule: jest.Mock } }[] = [];

    class WorkletAudioContext extends FakeAudioContext {
      constructor() {
        super();
        const index = createdContexts.length;
        this.close = index === 0 ? ctx1Close : ctx2Close;
        this.audioWorklet =
          index === 0
            ? {
                addModule: jest.fn(
                  () =>
                    new Promise<void>((resolve) => {
                      resolveAddModule = resolve;
                    })
                ),
              }
            : undefined;
        createdContexts.push(this);
      }
    }

    class FakeWorkletNode extends FakeNode {
      port = { onmessage: null as ((event: MessageEvent) => void) | null };
    }

    const urlDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'URL');
    const workletDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'AudioWorkletNode');
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { AudioContext: WorkletAudioContext },
    });
    Object.defineProperty(globalThis, 'AudioWorkletNode', {
      configurable: true,
      value: FakeWorkletNode,
    });
    Object.defineProperty(globalThis, 'URL', {
      configurable: true,
      value: {
        createObjectURL: jest.fn(() => 'blob:mock'),
        revokeObjectURL: jest.fn(),
      },
    });
    mockGetUserMedia
      .mockResolvedValueOnce({ getTracks: () => [{ stop: track1Stop }] })
      .mockResolvedValueOnce({ getTracks: () => [{ stop: track2Stop }] });

    try {
      let renderer!: TestRenderer.ReactTestRenderer;
      await act(async () => {
        renderer = TestRenderer.create(<Harness />);
      });

      let firstPromise!: Promise<boolean>;
      await act(async () => {
        firstPromise = controller().start();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(typeof resolveAddModule).toBe('function');

      await act(async () => {
        controller().cancel();
        expect(await controller().start()).toBe(true);
      });
      expect(controller().isRecording).toBe(true);

      // Erst jetzt löst das alte Worklet auf: es darf Lauf 2 nicht ersetzen/stoppen.
      let firstResult = true;
      await act(async () => {
        resolveAddModule();
        firstResult = await firstPromise;
      });
      expect(firstResult).toBe(false);
      expect(track1Stop).toHaveBeenCalledTimes(1);
      expect(ctx1Close).toHaveBeenCalledTimes(1);
      expect(track2Stop).not.toHaveBeenCalled();
      expect(ctx2Close).not.toHaveBeenCalled();
      expect(controller().isRecording).toBe(true);

      // Stoppen beendet weiterhin genau den zweiten Stream.
      await act(async () => {
        await controller().stop();
      });
      expect(track2Stop).toHaveBeenCalledTimes(1);
      expect(ctx2Close).toHaveBeenCalledTimes(1);

      await act(async () => {
        renderer.unmount();
      });
    } finally {
      if (urlDescriptor) Object.defineProperty(globalThis, 'URL', urlDescriptor);
      else delete (globalThis as { URL?: unknown }).URL;
      if (workletDescriptor) Object.defineProperty(globalThis, 'AudioWorkletNode', workletDescriptor);
      else delete (globalThis as { AudioWorkletNode?: unknown }).AudioWorkletNode;
    }
  });
});
