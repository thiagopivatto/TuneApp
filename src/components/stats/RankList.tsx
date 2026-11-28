export interface RankListItem {
  key: string;
  title: string;
  subtitle?: string;
  /** Valor destacado a direita (ex.: "12 vezes", "80%"). */
  value: string;
  /** Capa opcional (musicas). */
  image?: string;
}

/** Lista numerada (top artistas, musicas mais erradas...). */
export default function RankList({ items }: { items: RankListItem[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {items.map((item, i) => (
        <li key={item.key} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="shrink-0 w-7 h-7 rounded-full border-2 border-ink bg-candy-yellow font-display text-sm font-bold flex items-center justify-center"
          >
            {i + 1}
          </span>
          {item.image && (
            <img
              src={item.image}
              alt=""
              loading="lazy"
              className="shrink-0 w-10 h-10 rounded-lg border-2 border-ink object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold truncate">{item.title}</p>
            {item.subtitle && <p className="text-xs font-semibold opacity-70 truncate">{item.subtitle}</p>}
          </div>
          <span className="shrink-0 text-sm font-bold tabular-nums">{item.value}</span>
        </li>
      ))}
    </ol>
  );
}
