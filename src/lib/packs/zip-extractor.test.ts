import { createNativeExtractor } from './zip-extractor';

describe('createNativeExtractor', () => {
  test('P-10: serialisiert parallele Entpackungen über eine gemeinsame Queue', async () => {
    const events: string[] = [];
    const resolvers: (() => void)[] = [];
    const extractor = createNativeExtractor({
      unzip(zipUri) {
        events.push(`start:${zipUri}`);
        return new Promise<string>((resolve) => {
          resolvers.push(() => {
            events.push(`end:${zipUri}`);
            resolve(zipUri);
          });
        });
      },
    });

    const first = extractor.extract('a.zip', 'dir-a');
    const second = extractor.extract('b.zip', 'dir-b');
    await Promise.resolve();
    expect(events).toEqual(['start:a.zip']);

    resolvers[0]();
    await first;
    await Promise.resolve();
    expect(events).toEqual(['start:a.zip', 'end:a.zip', 'start:b.zip']);

    resolvers[1]();
    await second;
    expect(events).toEqual(['start:a.zip', 'end:a.zip', 'start:b.zip', 'end:b.zip']);
  });

  test('Fehler in einer Extraktion blockiert keine nachfolgende Extraktion', async () => {
    const failing = createNativeExtractor({
      async unzip() {
        throw new Error('kaputt');
      },
    });
    const succeeding = createNativeExtractor({
      async unzip(zipUri) {
        return zipUri;
      },
    });

    await expect(failing.extract('bad.zip', 'dir-bad')).rejects.toThrow('kaputt');
    await expect(succeeding.extract('ok.zip', 'dir-ok')).resolves.toBeUndefined();
  });
});
