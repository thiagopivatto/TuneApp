// Testes de regressao do brasao vetorial de rank (RankEmblem).
import { render } from '@testing-library/react';
import RankEmblem from '../../../src/components/rank/RankEmblem';
import { getTierInfo } from '../../../src/game/mmr';

function renderSvg(props: Parameters<typeof RankEmblem>[0]): SVGSVGElement {
  const { container } = render(<RankEmblem {...props} />);
  const svg = container.querySelector('svg');
  if (!svg) throw new Error('SVG nao renderizado');
  return svg as SVGSVGElement;
}

/** Quantidade esperada de poligonos para cada tier (escudo + nucleo + asas + coroa + simbolo). */
function expectedPolygons(tier: number): number {
  const info = getTierInfo(tier);
  let count = 2; // escudo externo + nucleo interno
  if (tier >= 16) count += 2; // asas Champion+
  if (tier >= 19) count += 2 + 1; // asas extras + coroa
  if (tier >= 22) count += 1; // estrela SSL
  else if (tier > 0) count += info.subTier; // chevrons I/II/III
  return count;
}

describe('RankEmblem', () => {
  describe('estrutura base', () => {
    it('renderiza um svg decorativo (aria-hidden) com viewBox 64x64', () => {
      const svg = renderSvg({ tier: 5 });
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('viewBox')).toBe('0 0 64 64');
    });

    it('usa o tamanho "md" (48px) por padrao e className vazio', () => {
      const svg = renderSvg({ tier: 5 });
      expect(svg.getAttribute('width')).toBe('48');
      expect(svg.getAttribute('height')).toBe('48');
      expect(svg.getAttribute('class')).toBe('shrink-0 select-none ');
    });

    it.each([
      ['xs', '24'],
      ['sm', '34'],
      ['md', '48'],
      ['lg', '68'],
    ] as const)('tamanho %s resulta em %spx', (size, px) => {
      const svg = renderSvg({ tier: 3, size });
      expect(svg.getAttribute('width')).toBe(px);
      expect(svg.getAttribute('height')).toBe(px);
    });

    it('aplica className customizada junto das classes base', () => {
      const svg = renderSvg({ tier: 3, className: 'minha-classe' });
      expect(svg.getAttribute('class')).toContain('shrink-0 select-none');
      expect(svg.getAttribute('class')).toContain('minha-classe');
    });

    it('aplica o glow do tier como drop-shadow no style', () => {
      const svg = renderSvg({ tier: 7 });
      const glow = getTierInfo(7).glowColor;
      const style = svg.getAttribute('style') ?? '';
      expect(style).toContain('drop-shadow');
      expect(style.replace(/\s/g, '')).toContain(glow.replace(/\s/g, ''));
    });

    it('define o gradiente com id unico por tier+tamanho e cores do tier', () => {
      const svg = renderSvg({ tier: 8, size: 'lg' });
      const gradient = svg.querySelector('linearGradient');
      expect(gradient?.getAttribute('id')).toBe('rk-grad-8-lg');
      const stops = svg.querySelectorAll('stop');
      const info = getTierInfo(8);
      expect(stops).toHaveLength(2);
      expect(stops[0].getAttribute('stop-color')).toBe(info.primaryColor);
      expect(stops[1].getAttribute('stop-color')).toBe(info.secondaryColor);
      // O contorno do escudo referencia o gradiente.
      const shield = svg.querySelectorAll('polygon')[0];
      expect(shield.getAttribute('stroke')).toBe('url(#rk-grad-8-lg)');
    });
  });

  describe('todos os tiers (0..22)', () => {
    const tiers = Array.from({ length: 23 }, (_, i) => i);

    it.each(tiers)('tier %i renderiza o numero correto de poligonos e simbolos', (tier) => {
      const svg = renderSvg({ tier });
      expect(svg.querySelectorAll('polygon')).toHaveLength(expectedPolygons(tier));
    });

    it.each(tiers)('tier %i usa as cores da familia no gradiente', (tier) => {
      const svg = renderSvg({ tier });
      const info = getTierInfo(tier);
      const stops = svg.querySelectorAll('stop');
      expect(stops[0].getAttribute('stop-color')).toBe(info.primaryColor);
      expect(stops[1].getAttribute('stop-color')).toBe(info.secondaryColor);
    });

    it.each(tiers.filter((t) => t > 0 && t < 22))(
      'tier %i desenha tantos chevrons brancos quanto o subtier (I/II/III)',
      (tier) => {
        const svg = renderSvg({ tier });
        const group = Array.from(svg.querySelectorAll('g')).find((g) => g.getAttribute('fill') === '#ffffff');
        expect(group).toBeDefined();
        expect(group!.querySelectorAll('polygon')).toHaveLength(getTierInfo(tier).subTier);
      }
    );
  });

  describe('Unranked (tier 0)', () => {
    it('mostra o "?" central, sem chevrons, asas, coroa ou estrela', () => {
      const svg = renderSvg({ tier: 0 });
      const text = svg.querySelector('text');
      expect(text?.textContent).toBe('?');
      expect(text?.getAttribute('fill')).toBe(getTierInfo(0).secondaryColor);
      expect(svg.querySelector('g')).toBeNull();
      expect(svg.querySelectorAll('polygon')).toHaveLength(2);
    });

    it('usa opacidade menor (0.22) no nucleo', () => {
      const svg = renderSvg({ tier: 0 });
      expect(svg.querySelectorAll('polygon')[1].getAttribute('fill-opacity')).toBe('0.22');
    });

    it('tier negativo usa o estilo Unranked, mas fica sem simbolo central', () => {
      // BUG (menor): getTierInfo trata tier <= 0 como Unranked, porem o "?" so e desenhado para tier === 0.
      const svg = renderSvg({ tier: -3 });
      expect(svg.querySelector('text')).toBeNull();
      expect(svg.querySelectorAll('polygon')).toHaveLength(2);
      const stops = svg.querySelectorAll('stop');
      expect(stops[0].getAttribute('stop-color')).toBe(getTierInfo(0).primaryColor);
    });
  });

  describe('tiers ranqueados comuns (1..15)', () => {
    it('nao mostram "?", asas nem coroa; nucleo com opacidade 0.32', () => {
      const svg = renderSvg({ tier: 9 });
      expect(svg.querySelector('text')).toBeNull();
      expect(svg.querySelectorAll('g')).toHaveLength(1); // so o grupo de chevrons
      expect(svg.querySelectorAll('polygon')[1].getAttribute('fill-opacity')).toBe('0.32');
    });

    it('tier 15 (Diamond III) ainda nao tem asas', () => {
      const svg = renderSvg({ tier: 15 });
      expect(svg.querySelector('g[opacity="0.85"]')).toBeNull();
    });
  });

  describe('Champion (16..18)', () => {
    it.each([16, 17, 18])('tier %i tem 2 asas e nao tem coroa', (tier) => {
      const svg = renderSvg({ tier });
      const wings = svg.querySelector('g[opacity="0.85"]');
      expect(wings).not.toBeNull();
      expect(wings!.querySelectorAll('polygon')).toHaveLength(2);
      expect(svg.querySelector('polygon[fill="#fbbf24"]')).toBeNull();
    });
  });

  describe('Grand Champion (19..21)', () => {
    it.each([19, 20, 21])('tier %i tem 4 asas e coroa dourada', (tier) => {
      const svg = renderSvg({ tier });
      const wings = svg.querySelector('g[opacity="0.85"]');
      expect(wings!.querySelectorAll('polygon')).toHaveLength(4);
      expect(svg.querySelector('polygon[fill="#fbbf24"]')).not.toBeNull();
      expect(svg.querySelector('polygon[fill="#f472b6"]')).toBeNull();
    });
  });

  describe('Supersonic Legend (22+)', () => {
    it('tem 4 asas, coroa neon rosa e estrela branca central, sem chevrons', () => {
      const svg = renderSvg({ tier: 22 });
      expect(svg.querySelector('g[opacity="0.85"]')!.querySelectorAll('polygon')).toHaveLength(4);
      expect(svg.querySelector('polygon[fill="#f472b6"]')).not.toBeNull();
      expect(svg.querySelector('polygon[fill="#fbbf24"]')).toBeNull();
      const star = svg.querySelector('polygon[stroke="#f472b6"][fill="#ffffff"]');
      expect(star).not.toBeNull();
      expect(svg.querySelector('g[fill="#ffffff"]')).toBeNull();
      expect(svg.querySelector('text')).toBeNull();
    });

    it('tiers acima de 22 sao limitados ao SSL', () => {
      const svg = renderSvg({ tier: 40 });
      expect(svg.querySelectorAll('polygon')).toHaveLength(expectedPolygons(22));
      expect(svg.querySelector('polygon[fill="#f472b6"]')).not.toBeNull();
    });
  });
});
