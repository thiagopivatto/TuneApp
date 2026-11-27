import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Props<T> {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  /** Altura de cada linha em rem (inclui o espaco entre linhas). */
  rowRem?: number;
  /** Maximo de colunas (padrao 2). */
  maxCols?: number;
}

/**
 * Grade que mostra apenas o que cabe no espaco disponivel (sem rolagem) e pagina o restante
 * com setas. Mede o container com ResizeObserver e usa a escala de fonte atual (rem).
 */
export default function PagedGrid<T>({ items, getKey, renderItem, rowRem = 4.2, maxCols = 2 }: Props<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ rows: 3, cols: 2 });
  const [page, setPage] = useState(0);

  useLayoutEffect(() => {
    const element = containerRef.current;
    // Defensivo: o ref sempre esta preenchido dentro do useLayoutEffect (o div e sempre renderizado).
    /* v8 ignore next -- @preserve */
    if (!element) return;

    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const cols = element.clientWidth >= rem * 24 ? maxCols : 1;
      const rowPx = rem * rowRem;
      const pagerPx = rem * 2.4;
      const fitsWithoutPager = Math.max(1, Math.floor(element.clientHeight / rowPx));
      const rows =
        items.length <= fitsWithoutPager * cols
          ? fitsWithoutPager
          : Math.max(1, Math.floor((element.clientHeight - pagerPx) / rowPx));
      setLayout((current) => (current.rows === rows && current.cols === cols ? current : { rows, cols }));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [items.length, rowRem, maxCols]);

  const pageSize = layout.rows * layout.cols;
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount - 1));
  }, [pageCount]);

  const start = page * pageSize;
  const visible = items.slice(start, start + pageSize);

  return (
    <div ref={containerRef} className="h-full min-h-0 flex flex-col">
      <div
        className="grid gap-2 content-start"
        style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}
      >
        {visible.map((item) => (
          <div key={getKey(item)} style={{ height: `${rowRem - 0.5}rem` }}>
            {renderItem(item)}
          </div>
        ))}
      </div>

      {pageCount > 1 && (
        <div className="mt-auto pt-1 flex items-center justify-center gap-3 text-sm text-[#ffffffb0]">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            aria-label="Previous"
            className="w-8 h-8 rounded-lg bg-[#ffffff10] border border-[#ffffff20] hover:bg-[#ffffff1c] disabled:opacity-30"
          >
            ‹
          </button>
          <span className="tabular-nums">
            {page + 1} / {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            disabled={page >= pageCount - 1}
            aria-label="Next"
            className="w-8 h-8 rounded-lg bg-[#ffffff10] border border-[#ffffff20] hover:bg-[#ffffff1c] disabled:opacity-30"
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}
