// Contrato de configuracao/deploy: Vercel, proxy da Deezer, variaveis de ambiente e vazamento de segredos.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, listFiles, readText } from './helpers';

interface Rewrite {
  source: string;
  destination: string;
}
const vercel = JSON.parse(readText('vercel.json')) as {
  framework?: string;
  buildCommand?: string;
  outputDirectory?: string;
  rewrites: Rewrite[];
};

describe('vercel.json', () => {
  it('declara o framework Vite, o build e a pasta de saida corretos', () => {
    expect(vercel.framework).toBe('vite');
    expect(vercel.buildCommand).toBe('npm run build');
    expect(vercel.outputDirectory).toBe('dist');
  });

  it('faz proxy de /api/deezer/* para a API da Deezer ANTES do fallback do SPA', () => {
    const deezerIndex = vercel.rewrites.findIndex((r) => r.source === '/api/deezer/:path*');
    expect(deezerIndex).toBe(0);
    expect(vercel.rewrites[deezerIndex].destination).toBe('https://api.deezer.com/:path*');
  });

  it('o fallback do SPA aponta para index.html e nao engole rotas /api/', () => {
    const fallback = vercel.rewrites.find((r) => r.destination === '/index.html')!;
    expect(fallback).toBeDefined();
    const pattern = new RegExp(`^${fallback.source}$`);
    expect(pattern.test('/api/deezer/search')).toBe(false);
    expect(pattern.test('/')).toBe(true);
    expect(pattern.test('/qualquer-rota')).toBe(true);
  });

  it('o proxy de producao e o do Vite (dev/preview) apontam para o mesmo destino', () => {
    const viteConfig = readText('vite.config.ts');
    expect(viteConfig).toContain("target: 'https://api.deezer.com'");
    expect(viteConfig).toContain("'/api/deezer'");
  });
});

describe('variaveis de ambiente', () => {
  const example = readText('.env.example');

  it('.env.example documenta as variaveis lidas pelo front (VITE_*) sem valores reais', () => {
    expect(example).toMatch(/^VITE_SUPABASE_URL=https:\/\/seu-projeto\.supabase\.co$/m);
    expect(example).toMatch(/^VITE_SUPABASE_ANON_KEY=sua-anon-public-key$/m);
  });

  it('o front le exatamente as variaveis documentadas', () => {
    const supabaseLib = readText('src', 'lib', 'supabase.ts');
    expect(supabaseLib).toContain('import.meta.env.VITE_SUPABASE_URL');
    expect(supabaseLib).toContain('import.meta.env.VITE_SUPABASE_ANON_KEY');
  });

  it('arquivos .env reais e relatorios de cobertura nao sao versionados', () => {
    const gitignore = readText('.gitignore');
    expect(gitignore).toMatch(/^\.env$/m);
    expect(gitignore).toMatch(/^\.env\.\*$/m);
    expect(gitignore).toMatch(/^!\.env\.example$/m);
    expect(gitignore).toMatch(/^coverage$/m);
    expect(gitignore).toMatch(/^supabase\/\.temp$/m);
  });
});

describe('script de deploy das Edge Functions (supabase-deploy.bat)', () => {
  const script = readText('supabase-deploy.bat');

  it('publica as duas funcoes sem exigir JWT (visitantes anonimos) e sem Docker', () => {
    expect(script).toMatch(/functions deploy match-create --no-verify-jwt --use-api/);
    expect(script).toMatch(/functions deploy music-sync --no-verify-jwt --use-api/);
  });

  it('mapeia o caminho UNC com pushd (npx falha direto em UNC) e vincula ao projeto correto', () => {
    expect(script).toMatch(/pushd "%~dp0"/);
    expect(script).toMatch(/set PROJECT_REF=cbwuifpivwhpwnhysvni/);
    expect(script).toMatch(/supabase link --project-ref %PROJECT_REF%/);
  });
});

describe('scripts npm', () => {
  const pkg = JSON.parse(readText('package.json')) as { scripts: Record<string, string> };

  it('expoe os scripts de qualidade (test, test:coverage, typecheck:tests)', () => {
    for (const name of ['test', 'test:watch', 'test:coverage', 'typecheck', 'typecheck:tests', 'build']) {
      expect(pkg.scripts[name], `script ausente: ${name}`).toBeTruthy();
    }
  });

  it('o runner conhece todos os modos usados pelos scripts', () => {
    const runner = readText('scripts', 'vite-run.mjs');
    for (const mode of ['test', 'test:watch', 'test:coverage', 'typecheck:tests']) {
      expect(runner).toContain(`'${mode}'`);
    }
  });
});

describe('seguranca: nenhum segredo no repositorio', () => {
  const SCANNED_EXT = /\.(ts|tsx|js|mjs|json|md|bat|sql|html|css|example)$/;
  const files = [
    ...listFiles('src', (f) => SCANNED_EXT.test(f)),
    ...listFiles('supabase', (f) => SCANNED_EXT.test(f)),
    ...listFiles('scripts', (f) => SCANNED_EXT.test(f)),
    ...['README.md', '.env.example', 'vercel.json', 'package.json', 'supabase-deploy.bat', 'iniciar.bat'].map((f) =>
      path.join(ROOT, f)
    ),
  ];

  const FORBIDDEN: [string, RegExp][] = [
    ['chave secreta do Supabase (sb_secret_)', /sb_secret_[A-Za-z0-9_-]{10,}/],
    ['token de acesso pessoal do Supabase (sbp_)', /\bsbp_[a-f0-9]{30,}\b/],
    ['JWT de service_role', /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
    ['senha de banco em connection string', /postgres(ql)?:\/\/[^:\s]+:(?!\[YOUR-DATABASE-PASSWORD\])[^@\s]{6,}@/],
  ];

  it.each(FORBIDDEN)('nao contem %s', (_label, pattern) => {
    const leaks = files.filter((file) => pattern.test(fs.readFileSync(file, 'utf8')));
    expect(leaks.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it('o bundle do front nao referencia SUPABASE_SERVICE_ROLE_KEY (so as Edge Functions)', () => {
    const offenders = listFiles('src', (f) => /\.tsx?$/.test(f)).filter((f) =>
      /SERVICE_ROLE/i.test(fs.readFileSync(f, 'utf8'))
    );
    expect(offenders).toEqual([]);
  });
});
