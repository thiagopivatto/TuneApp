// Cliente Supabase falso (hermetico) para os testes do grupo g3.
// Cada `from(tabela)` consome o proximo resultado enfileirado para a tabela (FIFO);
// o builder e encadeavel (qualquer metodo devolve o proprio builder) e "thenable".
import { vi } from 'vitest';

export interface FakeResult {
  data?: unknown;
  error?: { message: string } | null;
}

export interface FakeOp {
  method: string;
  args: unknown[];
}

export interface FakeCall {
  table: string;
  ops: FakeOp[];
}

export function createFakeSupabase() {
  const queues = new Map<string, FakeResult[]>();
  const calls: FakeCall[] = [];

  function makeBuilder(table: string, result: FakeResult): unknown {
    const call: FakeCall = { table, ops: [] };
    calls.push(call);
    const proxy: unknown = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'then') {
            return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
              Promise.resolve({ data: result.data ?? null, error: result.error ?? null }).then(resolve, reject);
          }
          return (...args: unknown[]) => {
            call.ops.push({ method: String(prop), args });
            return proxy;
          };
        },
      }
    );
    return proxy;
  }

  const client = {
    from: vi.fn((table: string) => makeBuilder(table, queues.get(table)?.shift() ?? {})),
    rpc: vi.fn(),
    auth: {
      getSession: vi.fn(),
      linkIdentity: vi.fn() as ReturnType<typeof vi.fn> | undefined,
      signInWithOAuth: vi.fn(),
    },
    functions: { invoke: vi.fn() },
  };

  return {
    client,
    calls,
    /** Enfileira o resultado da proxima consulta a `table`. */
    enqueue(table: string, ...results: FakeResult[]): void {
      const q = queues.get(table) ?? [];
      q.push(...results);
      queues.set(table, q);
    },
    /** Todas as chamadas feitas a uma tabela, em ordem. */
    callsFor(table: string): FakeCall[] {
      return calls.filter((c) => c.table === table);
    },
    /** Argumentos da primeira ocorrencia de `method` em uma chamada. */
    opArgs(call: FakeCall, method: string): unknown[] | undefined {
      return call.ops.find((o) => o.method === method)?.args;
    },
    /** Todas as ocorrencias de um metodo em uma chamada. */
    opsOf(call: FakeCall, method: string): unknown[][] {
      return call.ops.filter((o) => o.method === method).map((o) => o.args);
    },
  };
}

export type FakeSupabase = ReturnType<typeof createFakeSupabase>;
