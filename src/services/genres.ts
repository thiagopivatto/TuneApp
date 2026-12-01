import { Source } from '../types/game';

interface GenreItem {
  id: string;
  name: string;
  emoji: string;
}

export interface GenreFamily {
  id: string;
  name: string;
  emoji: string;
  subs: GenreItem[];
}

/** Subgêneros curados. A busca no Deezer usa o nome, não a lista rasa de gêneros da API. */
export const GENRE_FAMILIES: GenreFamily[] = [
  {
    id: 'rock',
    name: 'Rock',
    emoji: '🎸',
    subs: [
      { id: 'rock', name: 'Rock', emoji: '🎸' },
      { id: 'metal', name: 'Metal', emoji: '🤘' },
      { id: 'punk', name: 'Punk', emoji: '🧷' },
      { id: 'emo', name: 'Emo', emoji: '🖤' },
      { id: 'grunge', name: 'Grunge', emoji: '🌧️' },
      { id: 'indie-rock', name: 'Indie Rock', emoji: '🌙' },
      { id: 'alternative', name: 'Alternative', emoji: '⚡' },
    ],
  },
  {
    id: 'pop',
    name: 'Pop',
    emoji: '🎤',
    subs: [
      { id: 'pop', name: 'Pop', emoji: '🎤' },
      { id: 'dance-pop', name: 'Dance Pop', emoji: '💃' },
      { id: 'k-pop', name: 'K-Pop', emoji: '🌸' },
      { id: 'synthpop', name: 'Synthpop', emoji: '🎹' },
    ],
  },
  {
    id: 'hiphop',
    name: 'Hip-Hop',
    emoji: '🎧',
    subs: [
      { id: 'hip-hop', name: 'Hip-Hop', emoji: '🎧' },
      { id: 'rap', name: 'Rap', emoji: '🎙️' },
      { id: 'trap', name: 'Trap', emoji: '🔥' },
    ],
  },
  {
    id: 'electronic',
    name: 'Electronic',
    emoji: '🎛️',
    subs: [
      { id: 'electronic', name: 'Electronic', emoji: '🎛️' },
      { id: 'house', name: 'House', emoji: '🏠' },
      { id: 'techno', name: 'Techno', emoji: '🤖' },
      { id: 'drum-and-bass', name: 'Drum and Bass', emoji: '🥁' },
    ],
  },
  {
    id: 'brasil',
    name: 'Brasil',
    emoji: '🇧🇷',
    subs: [
      { id: 'brasil', name: 'Brasil', emoji: '🇧🇷' },
      { id: 'mpb', name: 'MPB', emoji: '🎼' },
      { id: 'sertanejo', name: 'Sertanejo', emoji: '🤠' },
      { id: 'funk', name: 'Funk', emoji: '🔊' },
      { id: 'pagode', name: 'Pagode', emoji: '🥁' },
      { id: 'bossa-nova', name: 'Bossa Nova', emoji: '☕' },
      { id: 'forro', name: 'Forró', emoji: '🪗' },
    ],
  },
  {
    id: 'more',
    name: 'Mais',
    emoji: '✨',
    subs: [
      { id: 'jazz', name: 'Jazz', emoji: '🎷' },
      { id: 'rnb', name: 'R&B', emoji: '💜' },
      { id: 'latin', name: 'Latin', emoji: '💃' },
      { id: 'country', name: 'Country', emoji: '🤠' },
      { id: 'reggae', name: 'Reggae', emoji: '🟢' },
    ],
  },
];

/**
 * Como carregar as faixas de cada gênero curado. `deezerId` é o gênero oficial do Deezer (top do gênero);
 * `queries` buscam playlists editoriais para os subgêneros que a API não separa.
 * Nunca se usa busca por texto em faixas: "Pop" traria músicas com a palavra pop.
 */
export interface GenreStrategy {
  deezerId?: number;
  queries?: string[];
}

export const GENRE_STRATEGY: Record<string, GenreStrategy> = {
  rock: { deezerId: 152 },
  metal: { deezerId: 464, queries: ['heavy metal essentials', 'metal classics'] },
  punk: { queries: ['punk rock classics', 'punk essentials'] },
  emo: { queries: ['emo rock hits', 'emo essentials'] },
  grunge: { queries: ['90s grunge hits', 'grunge essentials'] },
  'indie-rock': { queries: ['indie rock essentials', 'indie rock hits'] },
  alternative: { deezerId: 85 },
  pop: { deezerId: 132 },
  'dance-pop': { queries: ['dance pop hits', 'dance pop essentials'] },
  'k-pop': { queries: ['k-pop hits', 'top k-pop'] },
  synthpop: { queries: ['synthpop hits', '80s synthpop'] },
  'hip-hop': { queries: ['hip hop hits', 'hip hop classics'] },
  rap: { deezerId: 116 },
  trap: { queries: ['trap hits', 'trap essentials'] },
  electronic: { deezerId: 106 },
  house: { queries: ['house music hits', 'house essentials'] },
  techno: { queries: ['techno classics', 'techno essentials'] },
  'drum-and-bass': { queries: ['drum and bass hits', 'dnb classics'] },
  brasil: { deezerId: 75, queries: ['top brasil', 'sucessos brasil'] },
  mpb: { queries: ['mpb essenciais', 'clássicos mpb'] },
  sertanejo: { queries: ['top sertanejo', 'sertanejo hits'] },
  funk: { queries: ['funk brasil hits', 'top funk'] },
  pagode: { queries: ['pagode hits', 'samba e pagode'] },
  'bossa-nova': { queries: ['bossa nova classics', 'bossa nova'] },
  forro: { queries: ['forró hits', 'clássicos do forró'] },
  jazz: { deezerId: 129 },
  rnb: { deezerId: 165 },
  latin: { deezerId: 197 },
  country: { deezerId: 84 },
  reggae: { deezerId: 144 },
};

export function genreStrategy(id: string): GenreStrategy | undefined {
  return GENRE_STRATEGY[id];
}

export function genreSource(item: GenreItem): Source {
  return { id: item.id, type: 'genre', name: item.name, emoji: item.emoji };
}

export const QUICK_PICKS: Source[] = [
  genreSource({ id: 'rock', name: 'Rock', emoji: '🤘' }),
  genreSource({ id: 'brasil', name: 'Brasil', emoji: '🇧🇷' }),
  genreSource({ id: 'electronic', name: 'Electronic', emoji: '🎛️' }),
];

/** Busca só dentro do catálogo de gêneros (não mistura artista nem playlist). */
export function searchGenreCatalog(query: string): Source[] {
  const text = query.trim().toLowerCase();
  if (!text) return [];

  const seen = new Set<string>();
  const found: Source[] = [];
  for (const family of GENRE_FAMILIES) {
    const familyHit = family.name.toLowerCase().includes(text);
    for (const sub of family.subs) {
      if (!familyHit && !sub.name.toLowerCase().includes(text)) continue;
      if (seen.has(sub.id)) continue;
      seen.add(sub.id);
      found.push(genreSource(sub));
    }
  }
  return found;
}
