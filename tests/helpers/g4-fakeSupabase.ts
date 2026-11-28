// Cliente Supabase falso e controlavel para os testes do grupo g4 (matchmaking online).
// Nenhuma chamada de rede real e feita: tudo e resolvido por tabelas/handlers em memoria.
import { vi } from 'vitest';

export interface FakeResult {
  data: unknown;
  error: { message: string } | null;
}

export type RpcHandler = FakeResult | ((args: Record<string, unknown>) => FakeResult | Promise<FakeResult>);

export interface FakeChannelHandler {
  type: string;
  filter: Record<string, unknown>;
  callback: (payload: Record<string, unknown>) => void;
}

/** Canal realtime falso: registra callbacks de `.on(...)` para que os testes os disparem manualmente. */
export class FakeChannel {
  readonly handlers: FakeChannelHandler[] = [];
  readonly send = vi.fn(async (_message: unknown) => 'ok');
  readonly track = vi.fn(async (_payload: unknown) => 'ok');
  readonly unsubscribe = vi.fn(async () => 'ok');
  readonly presenceState = vi.fn(() => ({}) as Record<string, unknown[]>);
  readonly subscribe = vi.fn((cb?: (status: string) => void) => {
    this.subscribeCallback = cb;
    return this;
  });
  subscribeCallback: ((status: string) => void) | undefined;

  constructor(readonly name: string) {}

  on = (type: string, filter: Record<string, unknown>, callback: (payload: Record<string, unknown>) => void) => {
    this.handlers.push({ type, filter, callback });
    return this;
  };

  /** Dispara o callback registrado para (type, filtro.event). Retorna true se algum handler foi chamado. */
  emit(type: string, event: string | null, payload: Record<string, unknown>): boolean {
    const matching = this.handlers.filter(
      (h) => h.type === type && (event === null || (h.filter as { event?: string }).event === event)
    );
    matching.forEach((h) => h.callback(payload));
    return matching.length > 0;
  }

  /** Atalho para eventos de broadcast: callback recebe `{ payload }`. */
  broadcast(event: string, payload: unknown): boolean {
    return this.emit('broadcast', event, { payload });
  }
}

/** Query builder encadeavel e "thenable" por tabela. */
export class FakeQuery {
  readonly calls: Array<{ method: string; args: unknown[] }> = [];

  constructor(
    readonly table: string,
    private readonly result: FakeResult
  ) {}

  private record(method: string, args: unknown[]): this {
    this.calls.push({ method, args });
    return this;
  }

  select = (...args: unknown[]) => this.record('select', args);
  update = (...args: unknown[]) => this.record('update', args);
  eq = (...args: unknown[]) => this.record('eq', args);
  in = (...args: unknown[]) => {
    this.record('in', args);
    return Promise.resolve(this.result);
  };
  order = (...args: unknown[]) => {
    this.record('order', args);
    return Promise.resolve(this.result);
  };
  maybeSingle = (...args: unknown[]) => {
    this.record('maybeSingle', args);
    return Promise.resolve(this.result);
  };
}

export function createFakeSupabase() {
  const rpcHandlers: Record<string, RpcHandler> = {};
  const tables: Record<string, FakeResult> = {};
  const queries: FakeQuery[] = [];
  const channels: FakeChannel[] = [];

  const client = {
    rpcHandlers,
    tables,
    queries,
    channels,
    rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
      const handler = rpcHandlers[name];
      if (handler === undefined) return { data: null, error: null } as FakeResult;
      return typeof handler === 'function' ? await handler(args) : handler;
    }),
    functions: {
      invoke: vi.fn(
        async (_name: string, _opts: unknown): Promise<FakeResult> => ({ data: null, error: null })
      ),
    },
    from: vi.fn((table: string) => {
      const query = new FakeQuery(table, tables[table] ?? { data: null, error: null });
      queries.push(query);
      return query;
    }),
    channel: vi.fn((name: string, _opts?: unknown) => {
      const ch = new FakeChannel(name);
      channels.push(ch);
      return ch;
    }),
    removeChannel: vi.fn(async (_channel: unknown) => 'ok'),
  };
  return client;
}

export type FakeSupabase = ReturnType<typeof createFakeSupabase>;

/** Segura o cliente atual do modulo `src/lib/supabase` mockado (null = nao configurado). */
export const supabaseHolder: { client: FakeSupabase | null } = { client: null };
