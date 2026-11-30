/**
 * Origem das músicas além de décadas e países: trilhas de telas e idiomas.
 * Ambos viram uma fonte do tipo `genre` com id `screen:*` ou `lang:*`, resolvida por busca de playlist.
 */

export interface ScreenKind {
  id: 'movie' | 'series' | 'game';
  emoji: string;
  /** Chave de tradução do nome. */
  label: 'screenMovie' | 'screenSeries' | 'screenGame';
  queries: string[];
}

export const SCREEN_KINDS: ScreenKind[] = [
  { id: 'movie', emoji: '🎬', label: 'screenMovie', queries: ['movie soundtrack', 'film soundtrack hits', 'movie themes'] },
  { id: 'series', emoji: '📺', label: 'screenSeries', queries: ['tv series soundtrack', 'series theme songs', 'tv show music'] },
  { id: 'game', emoji: '🎮', label: 'screenGame', queries: ['video game soundtrack', 'video game music', 'gaming soundtrack'] },
];

export interface MusicLanguage {
  code: string;
  /** Nome em português, como os países. */
  name: string;
  /** Nome em inglês para a busca. */
  en: string;
  emoji: string;
}

/** Do idioma mais falado para o menos falado entre os que têm catálogo grande. */
export const LANGUAGES: MusicLanguage[] = [
  { code: 'en', name: 'Inglês', en: 'english', emoji: '🇬🇧' },
  { code: 'zh', name: 'Mandarim', en: 'mandarin', emoji: '🇨🇳' },
  { code: 'hi', name: 'Hindi', en: 'hindi', emoji: '🇮🇳' },
  { code: 'es', name: 'Espanhol', en: 'spanish', emoji: '🇪🇸' },
  { code: 'fr', name: 'Francês', en: 'french', emoji: '🇫🇷' },
  { code: 'ar', name: 'Árabe', en: 'arabic', emoji: '🇸🇦' },
  { code: 'pt', name: 'Português', en: 'portuguese', emoji: '🇧🇷' },
  { code: 'ru', name: 'Russo', en: 'russian', emoji: '🇷🇺' },
  { code: 'ja', name: 'Japonês', en: 'japanese', emoji: '🇯🇵' },
  { code: 'de', name: 'Alemão', en: 'german', emoji: '🇩🇪' },
  { code: 'ko', name: 'Coreano', en: 'korean', emoji: '🇰🇷' },
  { code: 'tr', name: 'Turco', en: 'turkish', emoji: '🇹🇷' },
  { code: 'it', name: 'Italiano', en: 'italian', emoji: '🇮🇹' },
];

/** Consultas de playlist para um id `screen:*` ou `lang:*`; `null` quando não é nenhum dos dois. */
export function originQueries(id: string): string[] | null {
  if (id.startsWith('screen:')) {
    return SCREEN_KINDS.find((kind) => kind.id === id.slice('screen:'.length))?.queries ?? null;
  }
  if (id.startsWith('lang:')) {
    const language = LANGUAGES.find((item) => item.code === id.slice('lang:'.length));
    return language ? [`${language.en} hits`, `${language.en} songs`] : null;
  }
  return null;
}
