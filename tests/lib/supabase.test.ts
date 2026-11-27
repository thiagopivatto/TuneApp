const { createClientMock, fakeClient } = vi.hoisted(() => {
  const fakeClient = { __fake: 'supabase-client' };
  return { fakeClient, createClientMock: vi.fn(() => fakeClient) };
});

const VALID_KEY = 'k'.repeat(40);

async function loadModule() {
  vi.resetModules();
  vi.doMock('@supabase/supabase-js', () => ({ createClient: createClientMock }));
  return await import('../../src/lib/supabase');
}

beforeEach(() => {
  createClientMock.mockClear();
});

afterEach(() => {
  vi.doUnmock('@supabase/supabase-js');
  vi.resetModules();
});

describe('lib/supabase - nao configurado (padrao dos testes)', () => {
  it('as variaveis vazias deixam o cliente nulo e nao criam cliente', async () => {
    const mod = await loadModule();
    expect(mod.isSupabaseConfigured).toBe(false);
    expect(mod.supabase).toBeNull();
    expect(mod.getSupabaseUrl()).toBe('');
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('variaveis indefinidas tambem resultam em nao configurado', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', undefined as unknown as string);
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', undefined as unknown as string);
    const mod = await loadModule();
    expect(mod.isSupabaseConfigured).toBe(false);
    expect(mod.supabase).toBeNull();
    expect(mod.getSupabaseUrl()).toBe('');
  });

  it('URL que nao comeca com http e rejeitada', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'abc.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', VALID_KEY);
    const mod = await loadModule();
    expect(mod.isSupabaseConfigured).toBe(false);
    expect(mod.supabase).toBeNull();
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('URL placeholder (seu-projeto.supabase.co) e rejeitada', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://seu-projeto.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', VALID_KEY);
    const mod = await loadModule();
    expect(mod.isSupabaseConfigured).toBe(false);
    expect(mod.supabase).toBeNull();
    expect(mod.getSupabaseUrl()).toBe('https://seu-projeto.supabase.co');
  });

  it('chave com 20 caracteres ou menos (curta/placeholder) e rejeitada', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'k'.repeat(20));
    const mod = await loadModule();
    expect(mod.isSupabaseConfigured).toBe(false);
    expect(mod.supabase).toBeNull();
  });

  it('chave so com espacos nas pontas e aparada antes de validar o tamanho', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', `   ${'k'.repeat(10)}   `);
    const mod = await loadModule();
    expect(mod.isSupabaseConfigured).toBe(false);
  });

  it('URL vazia com chave valida e rejeitada', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', VALID_KEY);
    const mod = await loadModule();
    expect(mod.isSupabaseConfigured).toBe(false);
  });
});

describe('lib/supabase - configurado', () => {
  it('cria o cliente com as opcoes de auth e realtime', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', VALID_KEY);
    const mod = await loadModule();

    expect(mod.isSupabaseConfigured).toBe(true);
    expect(mod.supabase).toBe(fakeClient);
    expect(mod.getSupabaseUrl()).toBe('https://abc.supabase.co');
    expect(createClientMock).toHaveBeenCalledTimes(1);
    expect(createClientMock).toHaveBeenCalledWith('https://abc.supabase.co', VALID_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      realtime: { params: { eventsPerSecond: 20 } },
    });
  });

  it('apara espacos da URL e da chave', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '  https://abc.supabase.co  ');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', `  ${VALID_KEY}\n`);
    const mod = await loadModule();

    expect(mod.getSupabaseUrl()).toBe('https://abc.supabase.co');
    expect(createClientMock).toHaveBeenCalledWith('https://abc.supabase.co', VALID_KEY, expect.any(Object));
  });

  it('aceita chave com exatamente 21 caracteres e URL http', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost:54321');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'k'.repeat(21));
    const mod = await loadModule();
    expect(mod.isSupabaseConfigured).toBe(true);
    expect(mod.supabase).toBe(fakeClient);
  });
});
