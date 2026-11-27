// Mock do `https://esm.sh/@supabase/supabase-js@2` usado pelas Edge Functions (Deno).
// Os testes configuram o retorno de `createClient` para simular o cliente admin.
import { vi } from 'vitest';

export const createClient = vi.fn();
