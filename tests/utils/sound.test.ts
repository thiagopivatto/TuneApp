import {
  playComboSound,
  playCorrectSound,
  playFinishSound,
  playGoSound,
  playHeartbeatSound,
  playRevealSound,
  playTickSound,
  playTransitionSound,
  playWrongSound,
} from '../../src/utils/sound';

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

/** Resumo de cada nota agendada: frequencia, tipo, inicio, duracao e ganho. */
function notesOf(ctx: FakeContext) {
  return ctx.oscillators.map((osc, i) => {
    const start = osc.start.mock.calls[0][0] as number;
    return {
      f: osc.frequency.setValueAtTime.mock.calls[0][0] as number,
      type: osc.type,
      offset: start - (ctx.currentTime + 0.01),
      duration: (osc.stop.mock.calls[0][0] as number) - start - 0.02,
      gain: ctx.gains[i].gain.setValueAtTime.mock.calls[0][0] as number,
    };
  });
}

let ctx: FakeContext;

beforeEach(() => {
  ctx = makeContext();
  getAudioContextMock.mockReset();
  getAudioContextMock.mockReturnValue(ctx);
});

describe('guardas de reproducao', () => {
  it('nao toca (nem acessa o contexto) quando esta mudo', () => {
    playTickSound(80, true);
    expect(getAudioContextMock).not.toHaveBeenCalled();
    expect(ctx.oscillators).toHaveLength(0);
  });

  it.each([0, -10])('nao toca com volume %i', (volume) => {
    playGoSound(volume, false);
    expect(getAudioContextMock).not.toHaveBeenCalled();
    expect(ctx.oscillators).toHaveLength(0);
  });

  it('nao falha sem AudioContext disponivel', () => {
    getAudioContextMock.mockReturnValue(null);
    expect(() => playTickSound(80, false)).not.toThrow();
    expect(ctx.oscillators).toHaveLength(0);
  });

  it('engole erros lancados pelo contexto de audio', () => {
    getAudioContextMock.mockImplementation(() => {
      throw new Error('audio bloqueado');
    });
    expect(() => playTickSound(80, false)).not.toThrow();
  });

  it('engole erros ao criar nos de audio', () => {
    ctx.createOscillator = () => {
      throw new Error('falha');
    };
    expect(() => playWrongSound(80, false)).not.toThrow();
  });

  it('retoma o contexto suspenso antes de tocar', () => {
    const suspended = makeContext('suspended');
    getAudioContextMock.mockReturnValue(suspended);
    playTickSound(80, false);
    expect(suspended.resume).toHaveBeenCalledTimes(1);
    expect(suspended.oscillators).toHaveLength(1);
  });

  it('ignora rejeicao ao retomar o contexto', async () => {
    const suspended = makeContext('suspended');
    suspended.resume.mockReturnValue(Promise.reject(new Error('negado')));
    getAudioContextMock.mockReturnValue(suspended);
    expect(() => playTickSound(80, false)).not.toThrow();
    await Promise.resolve();
    expect(suspended.oscillators).toHaveLength(1);
  });

  it('nao chama resume quando o contexto ja esta rodando', () => {
    playTickSound(80, false);
    expect(ctx.resume).not.toHaveBeenCalled();
  });
});

describe('ganho mestre e agendamento', () => {
  it('escala o ganho pelo volume (50% => 0.15)', () => {
    playTickSound(50, false);
    expect(notesOf(ctx)[0].gain).toBeCloseTo(0.15, 5);
  });

  it('limita o ganho mestre a 0.3', () => {
    playTickSound(100, false);
    expect(notesOf(ctx)[0].gain).toBeCloseTo(0.3, 5);
    ctx = makeContext();
    getAudioContextMock.mockReturnValue(ctx);
    playTickSound(500, false);
    expect(notesOf(ctx)[0].gain).toBeCloseTo(0.3, 5);
  });

  it('conecta oscilador -> ganho -> destino e agenda inicio/fim com rampa exponencial', () => {
    playTickSound(100, false);
    const osc = ctx.oscillators[0];
    const gain = ctx.gains[0];
    const start = 2.01;

    expect(osc.type).toBe('sine');
    expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(520, expect.closeTo(start, 5));
    expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.001, expect.closeTo(start + 0.09, 5));
    expect(osc.connect).toHaveBeenCalledWith(gain);
    expect(gain.connect).toHaveBeenCalledWith(ctx.destination);
    expect(osc.start).toHaveBeenCalledWith(expect.closeTo(start, 5));
    expect(osc.stop).toHaveBeenCalledWith(expect.closeTo(start + 0.09 + 0.02, 5));
  });
});

describe('sons individuais', () => {
  it('tick: uma nota de 520Hz', () => {
    playTickSound(100, false);
    expect(notesOf(ctx)).toEqual([
      { f: 520, type: 'sine', offset: expect.closeTo(0, 5), duration: expect.closeTo(0.09, 5), gain: expect.closeTo(0.3, 5) },
    ]);
  });

  it('go: uma nota de 880Hz', () => {
    playGoSound(100, false);
    const [n] = notesOf(ctx);
    expect(n.f).toBe(880);
    expect(n.duration).toBeCloseTo(0.22, 5);
  });

  it('transicao: duas notas triangulares com meio ganho', () => {
    playTransitionSound(100, false);
    const notes = notesOf(ctx);
    expect(notes.map((n) => n.f)).toEqual([360, 540]);
    expect(notes.map((n) => n.type)).toEqual(['triangle', 'triangle']);
    expect(notes.map((n) => n.offset)).toEqual([expect.closeTo(0, 5), expect.closeTo(0.05, 5)]);
    notes.forEach((n) => expect(n.gain).toBeCloseTo(0.15, 5));
  });

  it('batimento: duas notas graves senoidais com ganhos 1.3 e 1', () => {
    playHeartbeatSound(100, false);
    const notes = notesOf(ctx);
    expect(notes.map((n) => n.f)).toEqual([70, 60]);
    expect(notes.map((n) => n.type)).toEqual(['sine', 'sine']);
    expect(notes[0].gain).toBeCloseTo(0.39, 5);
    expect(notes[1].gain).toBeCloseTo(0.3, 5);
    expect(notes[1].offset).toBeCloseTo(0.14, 5);
    expect(notes.map((n) => n.duration)).toEqual([expect.closeTo(0.16, 5), expect.closeTo(0.2, 5)]);
  });

  it('revelacao: duas notas agudas triangulares', () => {
    playRevealSound(100, false);
    const notes = notesOf(ctx);
    expect(notes.map((n) => n.f)).toEqual([1046.5, 1568]);
    expect(notes[0].gain).toBeCloseTo(0.12, 5);
    expect(notes[1].gain).toBeCloseTo(0.105, 5);
    expect(notes[1].offset).toBeCloseTo(0.08, 5);
  });

  it('erro: duas notas dente-de-serra descendentes', () => {
    playWrongSound(100, false);
    const notes = notesOf(ctx);
    expect(notes.map((n) => n.f)).toEqual([220, 165]);
    expect(notes.map((n) => n.type)).toEqual(['sawtooth', 'sawtooth']);
    expect(notes[1].offset).toBeCloseTo(0.12, 5);
    notes.forEach((n) => expect(n.gain).toBeCloseTo(0.18, 5));
  });
});

describe('playCorrectSound', () => {
  const MAJOR = [523.25, 659.25, 783.99, 1046.5];

  it.each([
    [undefined, 2],
    [0, 2],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 4],
    [20, 4],
  ])('sequencia %s toca %i notas', (streak, count) => {
    if (streak === undefined) playCorrectSound(100, false);
    else playCorrectSound(100, false, streak);
    const notes = notesOf(ctx);
    expect(notes.map((n) => n.f)).toEqual(MAJOR.slice(0, count));
    expect(notes.map((n) => n.type)).toEqual(Array(count).fill('sine'));
    notes.forEach((n, i) => {
      expect(n.offset).toBeCloseTo(i * 0.07, 5);
      expect(n.duration).toBeCloseTo(0.16, 5);
    });
  });
});

describe('playComboSound', () => {
  const SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];

  it.each([
    [-5, 3],
    [0, 3],
    [1, 3],
    [2, 4],
    [4, 6],
    [6, 8],
    [10, 8],
  ])('nivel %i toca %i notas da escala', (level, count) => {
    playComboSound(100, false, level);
    const notes = notesOf(ctx);
    expect(notes.map((n) => n.f)).toEqual(SCALE.slice(0, count));
    expect(notes.map((n) => n.type)).toEqual(Array(count).fill('triangle'));
    notes.forEach((n, i) => {
      expect(n.offset).toBeCloseTo(i * 0.05, 5);
      expect(n.duration).toBeCloseTo(0.12, 5);
    });
  });
});

describe('playFinishSound', () => {
  it('vitoria: arpejo ascendente de 6 notas terminando longo', () => {
    playFinishSound(100, false, true);
    const notes = notesOf(ctx);
    expect(notes.map((n) => n.f)).toEqual([523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5]);
    expect(notes.map((n) => n.type)).toEqual(Array(6).fill('triangle'));
    expect(notes.map((n) => n.duration)).toEqual([
      expect.closeTo(0.18, 5),
      expect.closeTo(0.18, 5),
      expect.closeTo(0.18, 5),
      expect.closeTo(0.18, 5),
      expect.closeTo(0.18, 5),
      expect.closeTo(0.5, 5),
    ]);
    notes.forEach((n, i) => expect(n.offset).toBeCloseTo(i * 0.12, 5));
  });

  it('derrota: tres notas descendentes', () => {
    playFinishSound(100, false, false);
    const notes = notesOf(ctx);
    expect(notes.map((n) => n.f)).toEqual([392, 330, 262]);
    expect(notes.map((n) => n.type)).toEqual(['triangle', 'triangle', 'triangle']);
    expect(notes.map((n) => n.offset)).toEqual([expect.closeTo(0, 5), expect.closeTo(0.2, 5), expect.closeTo(0.4, 5)]);
    expect(notes.map((n) => n.duration)).toEqual([expect.closeTo(0.25, 5), expect.closeTo(0.25, 5), expect.closeTo(0.45, 5)]);
  });

  it('respeita mudo em ambos os resultados', () => {
    playFinishSound(100, true, true);
    playFinishSound(100, true, false);
    expect(ctx.oscillators).toHaveLength(0);
  });
});
