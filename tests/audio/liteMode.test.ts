import { isLiteDevice, setLiteOverride, tracksToWarm } from '../../src/audio/liteMode';

describe('modo leve', () => {
  afterEach(() => {
    setLiteOverride(null);
    Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, get: () => 8 });
    Object.defineProperty(navigator, 'connection', { configurable: true, value: undefined });
  });

  it('o override manda no resultado', () => {
    setLiteOverride(true);
    expect(isLiteDevice()).toBe(true);
    expect(tracksToWarm(['a', '', undefined, 'b'])).toEqual(['a']);
    setLiteOverride(false);
    expect(isLiteDevice()).toBe(false);
    expect(tracksToWarm(['a', '', undefined, 'b'])).toEqual(['a', 'b']);
  });

  it('liga com poucos nucleos, economia de dados ou menos movimento', () => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, get: () => 4 });
    expect(isLiteDevice()).toBe(true);
    Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, get: () => 0 });
    expect(isLiteDevice()).toBe(false);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
    expect(isLiteDevice()).toBe(true);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: false, effectiveType: '2g' } });
    expect(isLiteDevice()).toBe(true);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: false, effectiveType: '4g' } });
    expect(isLiteDevice()).toBe(false);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: false } });
    const media = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    expect(isLiteDevice()).toBe(true);
    window.matchMedia = media;
  });

  it('sem navigator fica desligado', () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: undefined });
    expect(isLiteDevice()).toBe(false);
    if (desc) Object.defineProperty(globalThis, 'navigator', desc);
  });
});
