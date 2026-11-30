import { useSyncExternalStore } from 'react';
import { fontsUrl, resolveTheme } from './resolve';
import { DEFAULT_THEME, THEMES, ThemeDef, ThemeId, isThemeId } from './themes';

/** Tema escolhido neste aparelho. Nao mexe no volume nem nas outras preferencias. */
export const THEME_KEY = 'tuneapp.theme';

const listeners = new Set<() => void>();
let appliedVars: string[] = [];

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readThemeId(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    return isThemeId(raw) ? raw : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function loadFonts(def: ThemeDef): void {
  const url = fontsUrl(def);
  if (!url || def.id === DEFAULT_THEME) return;
  const id = `theme-fonts-${def.id}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = url;
  document.head.appendChild(link);
}

/** Aplica o tema no <html>: variaveis CSS, atributos e fontes. */
export function applyTheme(id: ThemeId = readThemeId()): void {
  if (typeof document === 'undefined') return;
  const def = THEMES[id];
  const { vars, colors } = resolveTheme(def);
  const root = document.documentElement;
  for (const name of appliedVars) root.style.removeProperty(name);
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  appliedVars = Object.keys(vars);
  root.dataset.theme = id;
  root.dataset.tone = def.tone;
  loadFonts(def);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.page[1]);
}

export function setTheme(id: ThemeId): void {
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    /* sem armazenamento: vale so ate fechar o app */
  }
  applyTheme(id);
  emit();
}

/** Cor de destaque do tema ativo (yellow, pink...) em hexadecimal, para canvas e SVG. */
export function accentColor(name: keyof ThemeDef['accents']): string {
  return resolveTheme(THEMES[readThemeId()]).colors.accents[name];
}

/** Cor do texto sobre o fundo no tema ativo (o branco do arcade). */
export function foregroundColor(): string {
  const def = THEMES[readThemeId()];
  return resolveTheme(def).colors.fg;
}

let current: ThemeId | null = null;
function snapshot(): ThemeId {
  const id = readThemeId();
  current = id;
  return id;
}

/** Tema atual; reage quando o jogador troca o tema no perfil. */
export function useTheme(): { themeId: ThemeId; theme: ThemeDef; setTheme: (id: ThemeId) => void } {
  const themeId = useSyncExternalStore(subscribeTheme, snapshot, () => current ?? DEFAULT_THEME);
  return { themeId, theme: THEMES[themeId], setTheme };
}
