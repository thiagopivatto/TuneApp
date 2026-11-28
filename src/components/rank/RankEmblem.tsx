import { getTierInfo } from '../../game/mmr';

interface Props {
  tier: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const PIXELS: Record<NonNullable<Props['size']>, number> = {
  xs: 24,
  sm: 34,
  md: 48,
  lg: 68,
};

/** Cor "ink" do tema (contorno escuro dos cartoes). */
const INK = '#1d1147';

/**
 * Brasao vetorial inspirado nos tiers do Rocket League:
 * escudo geometrico, chevrons/estrelas para I-II-III, asas laterais em Champion+ e coroa rosa em SSL.
 */
export default function RankEmblem({ tier, size = 'md', className = '' }: Props) {
  const info = getTierInfo(tier);
  const px = PIXELS[size];
  const gradId = `rk-grad-${tier}-${size}`;
  const isChampPlus = tier >= 16;
  const isGcPlus = tier >= 19;
  const isSsl = tier >= 22;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`shrink-0 select-none ${className}`}
      style={{ filter: `drop-shadow(0 2px 0 ${INK}) drop-shadow(0 0 4px ${info.glowColor})` }}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={info.primaryColor} />
          <stop offset="100%" stopColor={info.secondaryColor} />
        </linearGradient>
      </defs>

      {/* Asas laterais para Champion, Grand Champion e SSL */}
      {isChampPlus && (
        <g fill={`url(#${gradId})`} opacity="0.85">
          <polygon points="4,22 16,18 14,34 6,30" />
          <polygon points="60,22 48,18 50,34 58,30" />
          {isGcPlus && (
            <>
              <polygon points="2,32 14,30 13,42 5,39" />
              <polygon points="62,32 50,30 51,42 59,39" />
            </>
          )}
        </g>
      )}

      {/* Escudo externo */}
      <polygon
        points="32,5 52,14 48,41 32,58 16,41 12,14"
        fill={INK}
        stroke={`url(#${gradId})`}
        strokeWidth="3.2"
      />

      {/* Nucleo interno */}
      <polygon
        points="32,10 47,17 44,39 32,52 20,39 17,17"
        fill={`url(#${gradId})`}
        fillOpacity={tier === 0 ? 0.22 : 0.32}
      />

      {/* Coroa superior para Grand Champion / SSL */}
      {isGcPlus && (
        <polygon
          points="22,12 27,5 32,10 37,5 42,12"
          fill={isSsl ? '#f472b6' : '#fbbf24'}
        />
      )}

      {/* Simbolo central */}
      {tier === 0 && (
        <text
          x="32"
          y="38"
          textAnchor="middle"
          fill={info.secondaryColor}
          fontSize="20"
          fontWeight="800"
          fontFamily="Fredoka, sans-serif"
        >
          ?
        </text>
      )}

      {isSsl && (
        <polygon
          points="32,16 36,27 47,27 38,34 41,45 32,38 23,45 26,34 17,27 28,27"
          fill="#ffffff"
          stroke="#f472b6"
          strokeWidth="1.5"
        />
      )}

      {tier > 0 && !isSsl && (
        <g fill="#ffffff">
          {info.subTier >= 1 && <polygon points="32,21 41,28 38,31 32,26 26,31 23,28" />}
          {info.subTier >= 2 && <polygon points="32,29 41,36 38,39 32,34 26,39 23,36" />}
          {info.subTier >= 3 && <polygon points="32,37 41,44 38,47 32,42 26,47 23,44" />}
        </g>
      )}
    </svg>
  );
}
