import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { AnimatedSplashOverlay } from './animated-icon';

let capturedCallback: ((finished: boolean) => void) | null = null;
let mockHideAsync: jest.Mock<Promise<void>, []>;

jest.mock('expo-splash-screen', () => ({
  hideAsync: () => mockHideAsync(),
}));

jest.mock('expo-image', () => ({
  Image: () => null,
}));

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args),
}));

jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  class MockKeyframe {
    duration() {
      return this;
    }
    withCallback(cb: (finished: boolean) => void) {
      capturedCallback = cb;
      return this;
    }
  }
  return {
    __esModule: true,
    default: {
      View: (props: Record<string, unknown>) => React.createElement(View, props),
    },
    Easing: {
      cubic: () => 0,
      out: (fn: unknown) => fn,
      in: (fn: unknown) => fn,
    },
    Keyframe: MockKeyframe,
  };
});

describe('AnimatedSplashOverlay (S-8)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    capturedCallback = null;
    mockHideAsync = jest.fn(() => Promise.resolve());
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('blendet das Overlay auch bei abgebrochener Animation (finished = false) aus', async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<AnimatedSplashOverlay />);
    });
    const initialView = renderer.root.find((node) => typeof node.props.onLayout === 'function');
    await act(async () => {
      initialView.props.onLayout();
      await Promise.resolve();
    });
    expect(capturedCallback).not.toBeNull();
    await act(async () => {
      capturedCallback!(false);
    });
    expect(renderer.toJSON()).toBeNull();
    await act(async () => renderer.unmount());
  });

  it('blendet das Overlay über den Fallback-Timer aus, wenn withCallback nie feuert', async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(<AnimatedSplashOverlay />);
    });
    const initialView = renderer.root.find((node) => typeof node.props.onLayout === 'function');
    await act(async () => {
      initialView.props.onLayout();
      await Promise.resolve();
    });
    expect(renderer.toJSON()).not.toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(1150);
    });
    expect(renderer.toJSON()).toBeNull();
    await act(async () => renderer.unmount());
  });
});
