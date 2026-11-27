import { useEffect, useRef, useState } from 'react';
import { Track, TrackDetails } from '../types/game';
import { getTrackDetails } from '../services/music';

export type DetailsMap = Record<string, TrackDetails>;

/**
 * Busca album e ano das faixas informadas (atual + proximas) em segundo plano.
 * Cada faixa e consultada uma unica vez; o resultado (mesmo vazio) fica guardado
 * para a tela de revelacao e para o resumo final.
 */
export function useTrackDetails(tracks: Track[]): DetailsMap {
  const [details, setDetails] = useState<DetailsMap>({});
  const requested = useRef(new Set<string>());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const key = tracks.map((track) => track.id).join(',');

  useEffect(() => {
    for (const track of tracks) {
      if (requested.current.has(track.id)) continue;
      requested.current.add(track.id);

      void getTrackDetails(track.id).then((result) => {
        if (mounted.current) setDetails((current) => ({ ...current, [track.id]: result }));
      });
    }
    // `key` representa a lista de ids; `tracks` muda de identidade a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return details;
}
