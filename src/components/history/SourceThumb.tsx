import type { SourceType } from '../../types/game';
import { SOURCE_EMOJI } from './format';

interface Props {
  image?: string;
  sourceType: SourceType;
  /** Classes de tamanho (ex.: "w-14 h-14"). */
  className?: string;
}

/** Imagem da fonte (artista/playlist...) ou, sem imagem, um emoji do tipo da fonte. */
export default function SourceThumb({ image, sourceType, className = 'w-14 h-14' }: Props) {
  // <span> (e nao <div>) para poder ficar dentro de <button>.
  const box = `${className} shrink-0 rounded-2xl border-[3px] border-ink overflow-hidden bg-grape-100 flex items-center justify-center`;
  if (image) {
    return (
      <span className={box}>
        <img src={image} alt="" loading="lazy" className="w-full h-full object-cover" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={`${box} text-2xl`}>
      {SOURCE_EMOJI[sourceType]}
    </span>
  );
}
