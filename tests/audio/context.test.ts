import {
  installFakeAudioContext,
  loadAudioModules,
  removeAudioContext,
} from '../helpers/g2-audio';

describe('getAudioContext', () => {
  it('devolve null quando window nao existe (SSR)', async () => {
    const { getAudioContext } = await loadAudioModules();
    vi.stubGlobal('window', undefined);
    expect(getAudioContext()).toBeNull();
  });

  it('devolve null quando o navegador nao suporta Web Audio', async () => {
    removeAudioContext();
    const { getAudioContext } = await loadAudioModules();
    expect(getAudioContext()).toBeNull();
  });

  it('cria o contexto com window.AudioContext e o reutiliza (singleton)', async () => {
    const { contexts } = installFakeAudioContext();
    const { getAudioContext } = await loadAudioModules();

    const first = getAudioContext();
    const second = getAudioContext();

    expect(first).toBe(contexts[0]);
    expect(second).toBe(first);
    expect(contexts).toHaveLength(1);
  });

  it('usa webkitAudioContext como fallback (Safari antigo)', async () => {
    const { contexts } = installFakeAudioContext({ via: 'webkitAudioContext' });
    const { getAudioContext } = await loadAudioModules();

    expect(getAudioContext()).toBe(contexts[0]);
    expect(contexts).toHaveLength(1);
  });

  it('devolve null se o construtor lancar e tenta de novo na proxima chamada', async () => {
    const { contexts } = installFakeAudioContext({ throwOnConstruct: true });
    const { getAudioContext } = await loadAudioModules();

    expect(getAudioContext()).toBeNull();
    expect(getAudioContext()).toBeNull();
    expect(contexts).toHaveLength(0);

    // Agora o navegador "libera" o contexto: a falha nao foi cacheada.
    const recovered = installFakeAudioContext();
    expect(getAudioContext()).toBe(recovered.contexts[0]);
  });
});

describe('unlockAudio', () => {
  it('nao faz nada quando nao ha AudioContext', async () => {
    removeAudioContext();
    const { unlockAudio } = await loadAudioModules();
    expect(() => unlockAudio()).not.toThrow();
  });

  it('retoma o contexto suspenso', async () => {
    const { contexts } = installFakeAudioContext({ state: 'suspended' });
    const { unlockAudio } = await loadAudioModules();

    unlockAudio();

    expect(contexts[0].resume).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(contexts[0].state).toBe('running');
  });

  it('nao chama resume quando o contexto ja esta rodando', async () => {
    const { contexts } = installFakeAudioContext({ state: 'running' });
    const { unlockAudio } = await loadAudioModules();

    unlockAudio();

    expect(contexts[0].resume).not.toHaveBeenCalled();
  });

  it('engole a rejeicao de resume (autoplay bloqueado)', async () => {
    const { contexts } = installFakeAudioContext({ state: 'suspended' });
    const { unlockAudio, getAudioContext } = await loadAudioModules();
    const ctx = getAudioContext();
    (ctx as unknown as { resumeRejects: boolean }).resumeRejects = true;

    expect(() => unlockAudio()).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(contexts[0].resume).toHaveBeenCalledTimes(1);
    expect(contexts[0].state).toBe('suspended');
  });
});
