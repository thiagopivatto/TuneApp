import fs from 'node:fs';
import path from 'node:path';
import { Language, TranslationKey, translations } from '../../src/i18n/translations';

const LANGUAGES: Language[] = ['en', 'pt', 'es'];
const SRC_DIR = path.resolve(__dirname, '../../src');

const PLACEHOLDER = /\{(\w+)\}/g;

function placeholdersOf(text: string): string[] {
  return Array.from(text.matchAll(PLACEHOLDER), (m) => m[1]).sort();
}

function listSourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [full] : [];
  });
}

describe('i18n/translations - consistencia entre idiomas', () => {
  const enKeys = Object.keys(translations.en).sort();

  it('exporta os tres idiomas esperados', () => {
    expect(Object.keys(translations).sort()).toEqual(['en', 'es', 'pt']);
  });

  it.each(LANGUAGES)('%s tem exatamente o mesmo conjunto de chaves de en', (lang) => {
    const keys = Object.keys(translations[lang]).sort();
    const missing = enKeys.filter((k) => !keys.includes(k));
    const extra = keys.filter((k) => !enKeys.includes(k));
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  });

  it.each(LANGUAGES)('%s nao possui textos vazios', (lang) => {
    const empty = Object.entries(translations[lang])
      .filter(([, value]) => typeof value !== 'string' || value.trim() === '')
      .map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it('os placeholders {nome} sao iguais nos tres idiomas para cada chave', () => {
    const mismatches: string[] = [];
    for (const key of enKeys as TranslationKey[]) {
      const reference = placeholdersOf(translations.en[key]);
      for (const lang of ['pt', 'es'] as const) {
        const current = placeholdersOf(translations[lang][key]);
        if (JSON.stringify(current) !== JSON.stringify(reference)) {
          mismatches.push(`${key} [${lang}]: {${current.join(',')}} != en {${reference.join(',')}}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('nao ha chaves ou colchetes soltos nos textos (placeholders malformados)', () => {
    const malformed: string[] = [];
    for (const lang of LANGUAGES) {
      for (const [key, value] of Object.entries(translations[lang])) {
        const withoutPlaceholders = value.replace(PLACEHOLDER, '');
        if (/[{}]/.test(withoutPlaceholders)) malformed.push(`${lang}.${key}`);
      }
    }
    expect(malformed).toEqual([]);
  });
});

describe('i18n/translations - uso das chaves no codigo-fonte', () => {
  // Observacao: esta varredura so enxerga chamadas estaticas t('chave') / t("chave").
  // Chaves dinamicas (ex.: t(`rank_${family}`), t(variavel), mapas de labelKey) nao sao verificadas aqui;
  // parte delas e coberta pelos testes dos respectivos modulos/componentes.
  const STATIC_T_CALL = /(?<![\w$.])t\(\s*(['"])([A-Za-z0-9_.-]+)\1/g;

  it('todas as chaves literais usadas em t(...) existem em en', () => {
    const files = listSourceFiles(SRC_DIR).filter((f) => !f.endsWith(`${path.sep}translations.ts`));
    expect(files.length).toBeGreaterThan(20);

    const known = new Set(Object.keys(translations.en));
    const missing = new Set<string>();
    let found = 0;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(STATIC_T_CALL)) {
        found += 1;
        if (!known.has(match[2])) {
          missing.add(`${match[2]}  (${path.relative(SRC_DIR, file).replace(/\\/g, '/')})`);
        }
      }
    }

    // Garante que a varredura realmente encontrou usos (evita falso positivo por regex quebrada).
    expect(found).toBeGreaterThan(50);
    expect(Array.from(missing).sort(), `Chaves ausentes em en: ${Array.from(missing).join(', ')}`).toEqual([]);
  });

  it('a regex de varredura reconhece aspas simples e duplas e ignora outras funcoes', () => {
    const sample = `t('a_b') t("c-d") format('x') obj.t('y') t(variavel) t( 'spaced' )`;
    const keys = Array.from(sample.matchAll(STATIC_T_CALL), (m) => m[2]);
    expect(keys).toEqual(['a_b', 'c-d', 'spaced']);
  });
});
