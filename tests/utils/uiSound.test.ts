import { playUiClick, setUiSoundGain, uiSoundsEnabled } from '../../src/utils/uiSound';

const { getAudioContextMock } = vi.hoisted(() => ({ getAudioContextMock: vi.fn() }));
vi.mock('../../src/audio/context', () => ({ getAudioContext: getAudioContextMock }));

interface FakeOscillator {
  type: string;
  frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface FakeGain {
  gain: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> };
  connect: ReturnType<typeof vi.fn>;
}

interface FakeContext {
  state: string;
  currentTime: number;
  destination: object;
  resume: ReturnType<typeof vi.fn>;
  oscillators: FakeOscillator[];
  gains: FakeGain[];
  createOscillator: () => FakeOscillator;
  createGain: () => FakeGain;
}

function makeContext(state = 'running'): FakeContext {
  const ctx: FakeContext = {
    state,
    currentTime: 2,
    destination: { id: 'destination' },
    resume: vi.fn(() => Promise.resolve()),
    oscillators: [],
    gains: [],
    createOscillator() {
      const osc: FakeOscillator = {
        type: 'sine-default',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      ctx.oscillators.push(osc);
      return osc;
    },
    createGain() {
      const gain: FakeGain = {
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      };
      ctx.gains.push(gain);
      return gain;
    },
  };
  return ctx;
}

let ctx: FakeContext;

beforeEach(() => {
  ctx = makeContext();
  getAudioContextMock.mockReset();
  getAudioContextMock.mockReturnValue(ctx);
  setUiSoundGain(100, false);
  localStorage.removeItem('tuneapp.uiSounds');
});

describe('uiSoundsEnabled', () => {
  it('fica ligado por padrao e desliga quando o valor e 0', () => {
    expect(uiSoundsEnabled()).toBe(true);
    localStorage.setItem('tuneapp.uiSounds', '0');
    expect(uiSoundsEnabled()).toBe(false);
    localStorage.setItem('tuneapp.uiSounds', '1');
    expect(uiSoundsEnabled()).toBe(true);
  });

  it('permanece ligado se o storage lancar', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(uiSoundsEnabled()).toBe(true);
    spy.mockRestore();
  });
});

describe('playUiClick', () => {
  it('nao toca quando a opcao, o mudo ou o volume estao desligados', () => {
    localStorage.setItem('tuneapp.uiSounds', '0');
    playUiClick();
    expect(getAudioContextMock).not.toHaveBeenCalled();

    localStorage.removeItem('tuneapp.uiSounds');
    setUiSoundGain(80, true);
    playUiClick();
    expect(getAudioContextMock).not.toHaveBeenCalled();

    setUiSoundGain(0, false);
    playUiClick();
    expect(getAudioContextMock).not.toHaveBeenCalled();

    setUiSoundGain(-5, false);
    playUiClick();
    expect(getAudioContextMock).not.toHaveBeenCalled();
    expect(ctx.oscillators).toHaveLength(0);
  });

  it('nao falha sem AudioContext disponivel', () => {
    getAudioContextMock.mockReturnValue(null);
    expect(() => playUiClick()).not.toThrow();
    expect(ctx.oscillators).toHaveLength(0);
  });

  it('engole erros do contexto de audio', () => {
    getAudioContextMock.mockImplementation(() => {
      throw new Error('audio bloqueado');
    });
    expect(() => playUiClick()).not.toThrow();
  });

  it('retoma o contexto suspenso e ignora rejeicao', async () => {
    const suspended = makeContext('suspended');
    suspended.resume.mockReturnValue(Promise.reject(new Error('negado')));
    getAudioContextMock.mockReturnValue(suspended);
    expect(() => playUiClick()).not.toThrow();
    await Promise.resolve();
    expect(suspended.resume).toHaveBeenCalledTimes(1);
    expect(suspended.oscillators).toHaveLength(1);
  });

  it('nao chama resume quando o contexto ja esta rodando', () => {
    playUiClick();
    expect(ctx.resume).not.toHaveBeenCalled();
  });

  it('agenda um clique curto em onda quadrada', () => {
    playUiClick();
    const osc = ctx.oscillators[0];
    const gain = ctx.gains[0];
    const start = 2.01;

    expect(osc.type).toBe('square');
    expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(740, expect.closeTo(start, 5));
    expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(0.08, expect.closeTo(start, 5));
    expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.001, expect.closeTo(start + 0.045, 5));
    expect(osc.connect).toHaveBeenCalledWith(gain);
    expect(gain.connect).toHaveBeenCalledWith(ctx.destination);
    expect(osc.start).toHaveBeenCalledWith(expect.closeTo(start, 5));
    expect(osc.stop).toHaveBeenCalledWith(expect.closeTo(start + 0.07, 5));
  });

  it('escala o ganho pelo volume e limita a 0.08', () => {
    setUiSoundGain(50, false);
    playUiClick();
    expect(ctx.gains[0].gain.setValueAtTime.mock.calls[0][0]).toBeCloseTo(0.04, 5);

    ctx = makeContext();
    getAudioContextMock.mockReturnValue(ctx);
    setUiSoundGain(200, false);
    playUiClick();
    expect(ctx.gains[0].gain.setValueAtTime.mock.calls[0][0]).toBeCloseTo(0.08, 5);
  });
});
