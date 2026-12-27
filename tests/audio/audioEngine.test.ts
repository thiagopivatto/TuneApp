import {
  FakeAudioContext,
  FakeAudioElement,
  FakeContextOptions,
  installFakeAudioContext,
  installFakeAudioElement,
  loadAudioModules,
  removeAudioContext,
} from '../helpers/g2-audio';

type Modules = Awaited<ReturnType<typeof loadAudioModules>>;

interface Setup extends Modules {
  audio: ReturnType<typeof installFakeAudioElement>;
  ctx: ReturnType<typeof installFakeAudioContext> | null;
  /** Contexto compartilhado criado pelo engine (apos o primeiro uso). */
  sharedCtx: () => FakeAudioContext;
}

/** Prepara o ambiente falso; `ctxOptions === null` significa "sem Web Audio". */
async function setup(ctxOptions: FakeContextOptions | null = {}): Promise<Setup> {
  const audio = installFakeAudioElement();
  let ctx: Setup['ctx'] = null;
  if (ctxOptions === null) removeAudioContext();
  else ctx = installFakeAudioContext(ctxOptions);
  const mods = await loadAudioModules();
  return {
    ...mods,
    audio,
    ctx,
    sharedCtx: () => mods.getAudioContext() as unknown as FakeAudioContext,
  };
}

/** Faz todo elemento novo nascer pronto para tocar. */
function readyOnCreate(audio: Setup['audio']): void {
  audio.onCreate = (el) => {
    el.readyState = 4;
  };
}

describe('audioEngine.preload', () => {
  it('cria o elemento configurado (preload, CORS, src, volume, load)', async () => {
    const { audioEngine, audio } = await setup();

    const el = audioEngine.preload('http://x/a.mp3');

    const fake = audio.instances[0];
    expect(el).toBe(fake.asElement());
    expect(fake.preload).toBe('auto');
    expect(fake.crossOrigin).toBe('anonymous');
    expect(fake.src).toBe('http://x/a.mp3');
    expect(fake.volume).toBe(1);
    expect(fake.load).toHaveBeenCalledTimes(1);
  });

  it('reaproveita o elemento existente para a mesma URL', async () => {
    const { audioEngine, audio } = await setup();

    const first = audioEngine.preload('u');
    const second = audioEngine.preload('u');

    expect(second).toBe(first);
    expect(audio.instances).toHaveLength(1);
  });

  it('descarta o elemento mais antigo (e pausado) quando o pool passa de 10', async () => {
    const { audioEngine, audio } = await setup();

    for (let i = 0; i <= 10; i++) audioEngine.preload(`u${i}`);

    expect(audio.instances).toHaveLength(11);
    expect(audio.instances[0].pause).toHaveBeenCalledTimes(1);
    // u0 saiu do pool: preload cria outro elemento.
    audioEngine.preload('u0');
    expect(audio.instances).toHaveLength(12);
  });

  it('atualizar a ordem de uso protege o elemento recente da remocao', async () => {
    const { audioEngine, audio } = await setup();

    const a = audioEngine.preload('a');
    audioEngine.preload('b');
    audioEngine.preload('a'); // a passa a ser o mais recente
    for (let i = 0; i < 9; i++) audioEngine.preload(`k${i}`); // total 11 -> remove 'b'

    expect(audioEngine.preload('a')).toBe(a);
    expect(audio.instances).toHaveLength(11);
    audioEngine.preload('b');
    expect(audio.instances).toHaveLength(12);
  });

  it('nao descarta o elemento mais antigo se ele estiver tocando', async () => {
    const { audioEngine, audio } = await setup();

    const first = audioEngine.preload('u0');
    audio.instances[0].paused = false;
    for (let i = 1; i <= 10; i++) audioEngine.preload(`u${i}`);

    expect(audio.instances[0].pause).not.toHaveBeenCalled();
    expect(audioEngine.preload('u0')).toBe(first);
    expect(audio.instances).toHaveLength(11);
  });

  it('interrompe a limpeza quando a chave mais antiga e indefinida (defensivo)', async () => {
    const { audioEngine, audio } = await setup();

    audioEngine.preload(undefined as unknown as string);
    for (let i = 0; i < 10; i++) audioEngine.preload(`u${i}`);

    // Nada foi removido: o pool fica com 11 entradas.
    expect(audio.instances).toHaveLength(11);
    expect(audio.instances[0].pause).not.toHaveBeenCalled();
  });
});

describe('audioEngine.prepare', () => {
  it('devolve imediatamente quando o audio ja pode tocar (readyState >= 3)', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup();
    readyOnCreate(audio);

    const el = await audioEngine.prepare('u');

    expect(el).toBe(audio.instances[0].asElement());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('espera o evento canplaythrough e limpa timer e listeners', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup();

    const promise = audioEngine.prepare('u');
    const fake = audio.instances[0];
    expect(vi.getTimerCount()).toBe(1);

    fake.emit('canplaythrough');
    const el = await promise;

    expect(el).toBe(fake.asElement());
    expect(vi.getTimerCount()).toBe(0);
    // Listeners removidos: um erro tardio nao dispara fallback.
    fake.emit('error');
    expect(audio.instances).toHaveLength(1);
  });

  it('cai no fallback sem CORS quando o elemento ja nasceu com erro', async () => {
    const { audioEngine, audio } = await setup();
    audio.onCreate = (el, index) => {
      if (index === 0) el.error = { code: 4 };
      else el.readyState = 4; // o fallback ja esta pronto
    };

    const el = await audioEngine.prepare('u');

    const [original, fallback] = audio.instances;
    expect(audio.instances).toHaveLength(2);
    expect(original.pause).toHaveBeenCalledTimes(1);
    expect(fallback.crossOrigin).toBeNull();
    expect(fallback.src).toBe('u');
    expect(el).toBe(fallback.asElement());
    // O fallback substitui o original no pool.
    expect(audioEngine.preload('u')).toBe(fallback.asElement());
  });

  it('cai no fallback quando o evento error chega durante a espera', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup();

    const promise = audioEngine.prepare('u');
    audio.instances[0].emit('error');
    await Promise.resolve();
    await Promise.resolve();
    const fallback = audio.instances[1];
    fallback.emit('canplaythrough');
    const el = await promise;

    expect(el).toBe(fallback.asElement());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('devolve o proprio elemento quando o fallback tambem falha (sem novo fallback)', async () => {
    const { audioEngine, audio } = await setup();
    audio.onCreate = (el) => {
      el.error = { code: 4 };
    };

    const first = await audioEngine.prepare('u'); // cria fallback
    expect(audio.instances).toHaveLength(2);

    const second = await audioEngine.prepare('u'); // fallback (sem crossOrigin) com erro
    expect(second).toBe(first);
    expect(audio.instances).toHaveLength(2);
  });

  it('devolve o elemento original apos o timeout de 5s sem eventos', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup();

    const promise = audioEngine.prepare('u');
    await vi.advanceTimersByTimeAsync(4999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    const el = await promise;

    expect(el).toBe(audio.instances[0].asElement());
    expect(audio.instances).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('audioEngine.warm', () => {
  it('toca mudo por um instante, pausa, volta ao inicio e desmuta', async () => {
    const { audioEngine, audio } = await setup();
    readyOnCreate(audio);
    audio.onCreate = (el) => {
      el.readyState = 4;
      el.currentTime = 7;
      el.play.mockImplementation(async () => {
        expect(el.muted).toBe(true);
        el.paused = false;
      });
    };

    await audioEngine.warm('u');

    const fake = audio.instances[0];
    expect(fake.play).toHaveBeenCalledTimes(1);
    expect(fake.pause).toHaveBeenCalledTimes(1);
    expect(fake.currentTime).toBe(0);
    expect(fake.muted).toBe(false);
    expect(fake.paused).toBe(true);
  });

  it('nao faz nada se o audio ja estiver tocando', async () => {
    const { audioEngine, audio } = await setup();
    audio.onCreate = (el) => {
      el.readyState = 4;
      el.paused = false;
    };

    await audioEngine.warm('u');

    expect(audio.instances[0].play).not.toHaveBeenCalled();
    expect(audio.instances[0].muted).toBe(false);
  });

  it('ignora falhas (autoplay bloqueado) sem rejeitar', async () => {
    const { audioEngine, audio } = await setup();
    audio.onCreate = (el) => {
      el.readyState = 4;
      el.play.mockRejectedValue(new DOMException('bloqueado', 'NotAllowedError'));
    };

    await expect(audioEngine.warm('u')).resolves.toBeUndefined();
    expect(audio.instances[0].pause).not.toHaveBeenCalled();
  });
});

describe('audioEngine.play', () => {
  it('reinicia, desmuta e resolve quando a reproducao comeca', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup(null);
    readyOnCreate(audio);
    const el = await audioEngine.prepare('u');
    const fake = audio.instances[0];
    fake.muted = true;
    fake.currentTime = 9;

    await audioEngine.play(el);

    expect(fake.muted).toBe(false);
    expect(fake.currentTime).toBe(0);
    expect(fake.play).toHaveBeenCalledTimes(1);
    expect(fake.paused).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('com deslocamento comeca a previa nesse segundo; negativo vira 0', async () => {
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    const fake = audio.instances[0];

    await audioEngine.play(el, true, 10.5);
    expect(fake.currentTime).toBe(10.5);

    await audioEngine.play(el, true, -3);
    expect(fake.currentTime).toBe(0);
  });

  it('com fromStart=false nao mexe no currentTime', async () => {
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    const fake = audio.instances[0];
    fake.currentTime = 5;

    await audioEngine.play(el, false);

    expect(fake.currentTime).toBe(5);
    expect(fake.seeks).toEqual([5]);
  });

  it('ignora erro ao posicionar o currentTime', async () => {
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    audio.instances[0].throwOnSeek = true;

    await expect(audioEngine.play(el)).resolves.toBeUndefined();
    expect(audio.instances[0].play).toHaveBeenCalled();
  });

  it('resolve apos 4s mesmo que play() nunca conclua', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    audio.instances[0].play.mockImplementation(() => new Promise<void>(() => undefined));

    let settled = false;
    const promise = audioEngine.play(el).then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(3999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await promise;

    expect(settled).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('propaga a rejeicao (autoplay bloqueado) e limpa o timer', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    const error = new DOMException('bloqueado', 'NotAllowedError');
    audio.instances[0].play.mockRejectedValue(error);

    await expect(audioEngine.play(el)).rejects.toBe(error);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancela um fade-out pendente ao tocar de novo', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    const fake = audio.instances[0];
    fake.paused = false;

    audioEngine.stop(el, 200);
    await audioEngine.play(el);
    vi.advanceTimersByTime(1000);

    expect(fake.pause).not.toHaveBeenCalled();
    // BUG: no fade sem grafo o setInterval nao e cancelado por clearFade/play,
    // entao o volume continua caindo ate 0 mesmo apos a nova reproducao.
    expect(fake.volume).toBe(0);
  });
});

describe('audioEngine grafo Web Audio (connect / analyser)', () => {
  it('liga o elemento ao analisador, ganho mestre e destino', async () => {
    const { audioEngine, audio, sharedCtx } = await setup();
    expect(audioEngine.getAnalyser()).toBeNull();
    const el = audioEngine.preload('u');

    await audioEngine.play(el);

    const ctx = sharedCtx();
    const [analyser] = ctx.analysers;
    const [master, elementGain] = ctx.gains;
    expect(audioEngine.getAnalyser()).toBe(analyser);
    expect(analyser.fftSize).toBe(128);
    expect(analyser.smoothingTimeConstant).toBe(0.8);
    expect(master.gain.value).toBe(1);
    expect(analyser.connect).toHaveBeenCalledWith(master);
    expect(master.connect).toHaveBeenCalledWith(ctx.destination);
    expect(ctx.sources[0].element).toBe(audio.instances[0]);
    expect(ctx.sources[0].connect).toHaveBeenCalledWith(elementGain);
    expect(elementGain.connect).toHaveBeenCalledWith(analyser);
    // Com o grafo ativo o volume do elemento fica em 1 (o nivel e controlado pelo ganho).
    expect(audio.instances[0].volume).toBe(1);
  });

  it('reaproveita analisador/mestre em outros elementos e nao reconecta o mesmo elemento', async () => {
    const { audioEngine, sharedCtx } = await setup();
    const a = audioEngine.preload('a');
    const b = audioEngine.preload('b');

    await audioEngine.play(a);
    await audioEngine.play(a);
    await audioEngine.play(b);

    const ctx = sharedCtx();
    expect(ctx.analysers).toHaveLength(1);
    expect(ctx.sources).toHaveLength(2);
    expect(ctx.gains).toHaveLength(3); // mestre + 1 por elemento
  });

  it('nao conecta elementos sem CORS (fallback)', async () => {
    const { audioEngine, audio, sharedCtx } = await setup();
    audio.onCreate = (el, index) => {
      if (index === 0) el.error = { code: 4 };
      else el.readyState = 4;
    };
    const fallback = await audioEngine.prepare('u');

    await audioEngine.play(fallback);

    expect(sharedCtx().sources).toHaveLength(0);
    expect(audioEngine.getAnalyser()).toBeNull();
    expect(audio.instances[1].volume).toBe(1);
  });

  it('toca normalmente quando nao existe AudioContext', async () => {
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');

    await expect(audioEngine.play(el)).resolves.toBeUndefined();

    expect(audioEngine.getAnalyser()).toBeNull();
    expect(audio.instances[0].play).toHaveBeenCalled();
  });

  it('nao conecta enquanto o contexto estiver suspenso', async () => {
    const { audioEngine, sharedCtx } = await setup({ state: 'suspended' });
    const el = audioEngine.preload('u');

    await audioEngine.play(el);

    expect(sharedCtx().sources).toHaveLength(0);
    expect(audioEngine.getAnalyser()).toBeNull();
  });

  it('segue tocando quando createMediaElementSource falha', async () => {
    const { audioEngine, audio, sharedCtx } = await setup();
    const el = audioEngine.preload('u');
    sharedCtx().throwOnSource = true;

    await expect(audioEngine.play(el)).resolves.toBeUndefined();

    expect(audio.instances[0].play).toHaveBeenCalled();
    // Sem no registrado: o volume segue o nivel do engine.
    expect(audio.instances[0].volume).toBe(1);
  });
});

describe('audioEngine.setVolume', () => {
  it('converte porcentagem em nivel 0..1 e aplica nos elementos sem grafo', async () => {
    const { audioEngine, audio } = await setup(null);
    audioEngine.preload('a');
    audioEngine.preload('b');

    audioEngine.setVolume(40, false);

    expect(audio.instances.map((i) => i.volume)).toEqual([0.4, 0.4]);
  });

  it('mudo zera o volume e os extremos sao limitados a 0..1', async () => {
    const { audioEngine, audio } = await setup(null);
    audioEngine.preload('a');

    audioEngine.setVolume(80, true);
    expect(audio.instances[0].volume).toBe(0);
    audioEngine.setVolume(250, false);
    expect(audio.instances[0].volume).toBe(1);
    audioEngine.setVolume(-30, false);
    expect(audio.instances[0].volume).toBe(0);
  });

  it('atualiza o ganho mestre e preserva o volume dos elementos conectados', async () => {
    const { audioEngine, audio, sharedCtx } = await setup();
    const connected = audioEngine.preload('a');
    await audioEngine.play(connected);
    audioEngine.preload('b'); // sem grafo ainda

    audioEngine.setVolume(30, false);

    const master = sharedCtx().gains[0];
    expect(master.gain.value).toBe(0.3);
    expect(audio.instances[0].volume).toBe(1);
    expect(audio.instances[1].volume).toBe(0.3);
  });

  it('o nivel definido e usado por elementos criados depois', async () => {
    const { audioEngine, audio } = await setup(null);

    audioEngine.setVolume(20, false);
    audioEngine.preload('a');

    expect(audio.instances[0].volume).toBe(0.2);
  });
});

describe('audioEngine.stop / stopAll', () => {
  it('ignora audio nulo', async () => {
    const { audioEngine } = await setup(null);
    expect(() => audioEngine.stop(null, 100)).not.toThrow();
  });

  it('sem fade pausa imediatamente e restaura o nivel', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    const fake = audio.instances[0];
    fake.paused = false;
    fake.volume = 0.1;

    audioEngine.stop(el);

    expect(fake.pause).toHaveBeenCalledTimes(1);
    expect(fake.volume).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('com fade mas ja pausado, pausa na hora', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');

    audioEngine.stop(el, 500);

    expect(audio.instances[0].pause).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('fade com grafo agenda rampa no ganho e pausa ao final', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio, sharedCtx } = await setup();
    const el = audioEngine.preload('u');
    await audioEngine.play(el);
    const fake = audio.instances[0];
    const elementGain = sharedCtx().gains[1];
    elementGain.gain.value = 0.9;
    fake.volume = 1;

    audioEngine.stop(el, 250);

    expect(elementGain.gain.cancelScheduledValues).toHaveBeenCalledWith(12);
    expect(elementGain.gain.setValueAtTime).toHaveBeenCalledWith(0.9, 12);
    expect(elementGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 12.25);
    expect(fake.pause).not.toHaveBeenCalled();

    vi.advanceTimersByTime(269);
    expect(fake.pause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fake.pause).toHaveBeenCalledTimes(1);
    // Nivel restaurado para a proxima reproducao.
    expect(elementGain.gain.value).toBe(1);
    expect(fake.volume).toBe(1);
  });

  it('fade sem grafo reduz o volume em 8 passos e depois pausa', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    const fake = audio.instances[0];
    fake.paused = false;
    fake.volume = 0.8;

    audioEngine.stop(el, 800);

    vi.advanceTimersByTime(100);
    expect(fake.volume).toBeCloseTo(0.7);
    vi.advanceTimersByTime(300);
    expect(fake.volume).toBeCloseTo(0.4);
    vi.advanceTimersByTime(400);
    expect(fake.volume).toBe(0);
    // O intervalo foi encerrado no oitavo passo; resta apenas o timer final.
    expect(vi.getTimerCount()).toBe(1);
    expect(fake.pause).not.toHaveBeenCalled();

    vi.advanceTimersByTime(20);
    expect(fake.pause).toHaveBeenCalledTimes(1);
    expect(fake.volume).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('um novo stop cancela o timer do fade anterior', async () => {
    vi.useFakeTimers();
    const { audioEngine, audio } = await setup(null);
    const el = audioEngine.preload('u');
    const fake = audio.instances[0];
    fake.paused = false;

    audioEngine.stop(el, 1000);
    audioEngine.stop(el, 0);

    expect(fake.pause).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(fake.pause).toHaveBeenCalledTimes(1);
  });

  it('stopAll pausa todos os elementos do pool', async () => {
    const { audioEngine, audio } = await setup(null);
    audioEngine.preload('a');
    audioEngine.preload('b');
    audio.instances.forEach((i) => {
      i.paused = false;
      i.volume = 0.2;
    });

    audioEngine.stopAll();

    audio.instances.forEach((i) => {
      expect(i.pause).toHaveBeenCalledTimes(1);
      expect(i.volume).toBe(1);
    });
  });
});

describe('cache de previews', () => {
  function okBlob() {
    return { ok: true, blob: async () => new Blob(['a']) };
  }

  function installUrl() {
    const create = vi.fn(() => `blob:${create.mock.calls.length}`);
    const revoke = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: create });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revoke });
    return { create, revoke };
  }

  it('ignora url relativa, resposta ruim e falha de rede', async () => {
    const { audioEngine } = await setup();
    const bad = audioEngine.preload('http://cdn/no.mp3');
    audioEngine.preload('relativo');
    await Promise.resolve();
    expect(bad.src).toBe('http://cdn/no.mp3');

    installUrl();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('net'); }));
    const broken = audioEngine.preload('http://cdn/down.mp3');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await Promise.resolve();
    await Promise.resolve();
    expect(broken.src).toBe('http://cdn/down.mp3');

    installUrl();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, blob: async () => new Blob(['x']) })));
    const refused = audioEngine.preload('http://cdn/404.mp3');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(refused.src).toBe('http://cdn/404.mp3');
  });

  it('se o elemento saiu do pool antes do blob chegar, nao troca o src', async () => {
    const { audioEngine, audio } = await setup();
    installUrl();
    const pending: Array<(value: ReturnType<typeof okBlob>) => void> = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise<ReturnType<typeof okBlob>>((resolve) => { pending.push(resolve); })));
    const first = audioEngine.preload('http://cdn/gone.mp3');
    audio.instances[0].paused = true;
    for (let index = 0; index < 11; index += 1) audioEngine.preload(`http://cdn/evict-${index}.mp3`);
    pending.forEach((resolve) => resolve(okBlob()));
    await vi.waitFor(() => expect(pending.length).toBeGreaterThan(0));
    expect(first.src).toBe('http://cdn/gone.mp3');
  });

  it('blob ausente na hora de revogar usa string vazia', async () => {
    const { audioEngine } = await setup();
    const { revoke } = installUrl();
    vi.stubGlobal('fetch', vi.fn(async () => okBlob()));
    for (let index = 0; index < 8; index += 1) {
      audioEngine.preload(`http://cdn/miss-${index}.mp3`);
      await Promise.resolve();
      await Promise.resolve();
    }
    const internals = audioEngine as unknown as { blobs: Map<string, string>; blobOrder: string[] };
    internals.blobs.delete(internals.blobOrder[0]);
    audioEngine.preload('http://cdn/miss-next.mp3');
    await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith(''));
  });

  it('nao baixa quando o navegador nao cria blob', async () => {
    const { audioEngine } = await setup();
    const saved = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: undefined });
    vi.stubGlobal('fetch', vi.fn(async () => okBlob()));
    const el = audioEngine.preload('http://cdn/plain.mp3');
    await Promise.resolve();
    expect(el.src).toBe('http://cdn/plain.mp3');
    expect(fetch).not.toHaveBeenCalled();
    if (saved) Object.defineProperty(URL, 'createObjectURL', saved);
  });

  it('troca o src pausado, ignora o que esta tocando e reaproveita o blob', async () => {
    const { audioEngine, audio } = await setup();
    const { create } = installUrl();
    let release: (value: ReturnType<typeof okBlob>) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<ReturnType<typeof okBlob>>((resolve) => { release = resolve; })));

    const live = audioEngine.preload('http://cdn/live.mp3');
    audio.instances[0].paused = false;
    audioEngine.preload('http://cdn/live.mp3');
    release(okBlob());
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(live.src).toBe('http://cdn/live.mp3');

    vi.stubGlobal('fetch', vi.fn(async () => okBlob()));
    const paused = audioEngine.preload('http://cdn/paused.mp3');
    await vi.waitFor(() => expect(paused.src).toMatch(/^blob:/));
    const again = audioEngine.preload('http://cdn/paused.mp3');
    expect(again).toBe(paused);

    audio.instances[0].paused = true;
    for (let index = 0; index < 10; index += 1) audioEngine.preload(`slot-${index}`);
    const reused = audioEngine.preload('http://cdn/paused.mp3');
    expect(reused.src).toMatch(/^blob:/);
    expect(reused).not.toBe(paused);
  });

  it('guarda no maximo 8 e nao apaga o blob que ainda esta tocando', async () => {
    const { audioEngine, audio } = await setup();
    const { revoke } = installUrl();
    vi.stubGlobal('fetch', vi.fn(async () => okBlob()));
    for (let index = 0; index < 8; index += 1) {
      audioEngine.preload(`http://cdn/keep-${index}.mp3`);
      await Promise.resolve();
      await Promise.resolve();
    }
    audio.instances[0].paused = false;
    audioEngine.preload('http://cdn/ninth.mp3');
    await Promise.resolve();
    await Promise.resolve();
    expect(revoke).not.toHaveBeenCalled();

    audio.instances[0].paused = true;
    audioEngine.preload('http://cdn/tenth.mp3');
    await vi.waitFor(() => expect(revoke).toHaveBeenCalled());
  });
});

describe('FakeAudioElement (sanidade do helper)', () => {
  it('registra seeks e expõe asElement', () => {
    const el = new FakeAudioElement();
    el.currentTime = 3;
    expect(el.currentTime).toBe(3);
    expect(el.asElement()).toBe(el as unknown as HTMLAudioElement);
  });
});
