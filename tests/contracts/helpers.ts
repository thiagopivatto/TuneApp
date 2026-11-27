// Utilitarios para os testes de contrato (leem arquivos do repositorio, sem rede nem banco).
import fs from 'node:fs';
import path from 'node:path';

/** Raiz do projeto: o runner (scripts/vite-run.mjs) sempre executa com cwd = raiz. */
export const ROOT = path.resolve(process.cwd());

const IGNORED_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git', '.temp', '.no-env']);

export function readText(...segments: string[]): string {
  return fs.readFileSync(path.join(ROOT, ...segments), 'utf8');
}

export function exists(...segments: string[]): boolean {
  return fs.existsSync(path.join(ROOT, ...segments));
}

/** Lista arquivos recursivamente (caminhos absolutos), ignorando pastas geradas. */
export function listFiles(dir: string, filter: (file: string) => boolean = () => true): string[] {
  const out: string[] = [];
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) walk(path.join(current, entry.name));
      } else {
        const full = path.join(current, entry.name);
        if (filter(full)) out.push(full);
      }
    }
  };
  walk(path.join(ROOT, dir));
  return out;
}

/** Ocorrencias (grupo 1) de uma regex global em varios arquivos, sem repeticao. */
export function collectMatches(files: string[], pattern: RegExp): string[] {
  const found = new Set<string>();
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const match of content.matchAll(pattern)) found.add(match[1]);
  }
  return [...found].sort();
}
