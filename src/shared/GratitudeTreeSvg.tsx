import {
  AUTUMN_FALLING_MAPLES,
  DECIDUOUS_BARK_HIGHLIGHTS,
  DECIDUOUS_BRANCHES,
  DECIDUOUS_TRUNK_PATH,
  GRATITUDE_INK,
  LEAF_CARD_PATH,
  MAPLE_PATH,
  PINE_GARLAND_PATHS,
  PINE_LIGHTS,
  PINE_SNOW_PATHS,
  PINE_STAR_POINTS,
  PINE_TIER_PATHS,
  PINE_TRUNK_HIGHLIGHT_PATH,
  PINE_TRUNK_PATH,
  SNOWFLAKE_PATH,
  SPRING_BLOSSOM_ACCENTS,
  SPRING_LEAF_ACCENTS,
  WINTER_BRANCH_SNOW,
  WINTER_SNOW_SPECKS,
  computeShapeTextSpec,
  getCanopyClusters
} from './gratitudeArt'
import type { GratitudeSeasonConfig } from './gratitudeSeasons'
import type { GratitudeLeafDto } from './types'

export function leafDisplayText(leaf: GratitudeLeafDto): string {
  if (leaf.kind === 'text') return leaf.textBody?.trim() || 'Grateful'
  return leaf.caption?.trim() || (leaf.kind === 'drawing' ? 'Drawing' : 'Voice note')
}

export function SeasonalShapeBadge({
  season,
  fill,
  border,
  className = 'h-10 w-10'
}: {
  season: GratitudeSeasonConfig
  fill: string
  border: string
  className?: string
}) {
  return (
    <svg viewBox="-96 -74 192 148" className={`overflow-visible drop-shadow-xs ${className}`} aria-hidden="true">
      {season.shape === 'ornament' && (
        <>
          <circle cx="0" cy="-58" r="7" fill="none" stroke="#DFA330" strokeWidth="4" />
          <rect x="-14" y="-52" width="28" height="12" rx="4" fill="#E3AA3A" />
          <circle cx="0" cy="4" r="52" fill={fill} stroke={border} strokeWidth="6" />
        </>
      )}
      {season.shape === 'maple' && (
        <>
          <path d="M0,43 Q-2,56 -6,64" fill="none" stroke={border} strokeWidth="7" strokeLinecap="round" />
          <path d={MAPLE_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />
        </>
      )}
      {season.shape === 'snowflake' && (
        <path d={SNOWFLAKE_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />
      )}
      {season.shape === 'leaf' && (
        <>
          <path d="M-74,12 Q-84,16 -92,24" fill="none" stroke={border} strokeWidth="7" strokeLinecap="round" />
          <path d={LEAF_CARD_PATH} fill={fill} stroke={border} strokeWidth="5.5" strokeLinejoin="round" />
        </>
      )}
    </svg>
  )
}

export function SeasonalTreeScene({ season, uid = 'main' }: { season: GratitudeSeasonConfig; uid?: string }) {
  const [c1, c2, c3, c4] = season.canopy
  const [t1, t2, t3] = season.trunk

  if (season.isPine) {
    return (
      <g aria-hidden="true">
        <defs>
          <radialGradient id={`pstar-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFD54F" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFD54F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="500" cy="578" rx="375" ry="28" className="fill-paper-deep/85" />
        <ellipse cx="500" cy="582" rx="275" ry="16" fill="#FFFFFF" className="opacity-55 dark:opacity-10" />
        <path d={PINE_TRUNK_PATH} fill={t1} />
        <path d={PINE_TRUNK_HIGHLIGHT_PATH} stroke={t2} strokeWidth="6" strokeLinecap="round" opacity="0.45" />
        <path d={PINE_TIER_PATHS[0]} fill={c4} />
        <path d={PINE_TIER_PATHS[1]} fill={c2} />
        <path d={PINE_TIER_PATHS[2]} fill={c1} />
        <path d={PINE_TIER_PATHS[3]} fill={c3} />
        {PINE_SNOW_PATHS.map((s, i) => (
          <path
            key={i}
            d={s.d}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={s.sw}
            strokeLinecap="round"
            className={s.darkClass}
          />
        ))}
        {PINE_GARLAND_PATHS.map((d, i) => (
          <path key={i} d={d} fill="none" stroke="#FFE082" strokeWidth="2.5" opacity="0.52" />
        ))}
        {PINE_LIGHTS.map(([lx, ly], idx) => (
          <g key={idx}>
            <circle cx={lx} cy={ly} r="8" fill="#FFD54F" opacity="0.30" />
            <circle cx={lx} cy={ly} r="3.2" fill="#FFF8E1" opacity="0.96" />
          </g>
        ))}
        <circle cx="500" cy="64" r="48" fill={`url(#pstar-${uid})`} />
        <polygon
          points={PINE_STAR_POINTS}
          fill="#FFB830"
          stroke="#FFFDF9"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </g>
    )
  }

  const isWinter = season.id === 'winter'
  const isSpring = season.id === 'spring'
  const isAutumn = season.id === 'autumn'
  const clusters = getCanopyClusters(season)

  return (
    <g aria-hidden="true">
      <defs>
        <radialGradient id={`sky-${season.id}-${uid}`} cx="50%" cy="42%" r="55%">
          <stop offset="0%" stopColor={season.skyGlow} stopOpacity="0.38" />
          <stop offset="100%" stopColor={season.skyGlow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="500" cy="260" rx="465" ry="260" fill={`url(#sky-${season.id}-${uid})`} className="dark:opacity-30" />
      <ellipse cx="500" cy="576" rx="385" ry="30" className="fill-paper-deep/85" />
      <g className={isWinter ? 'opacity-65 dark:opacity-35' : 'opacity-95 dark:opacity-75'}>
        {clusters.map((cl, i) => (
          <path key={i} d={cl.d} fill={cl.fill} opacity={cl.opacity} />
        ))}
      </g>
      <g>
        <path d={DECIDUOUS_TRUNK_PATH} fill={t1} />
        {DECIDUOUS_BRANCHES.map((b, i) => (
          <path key={i} d={b.d} fill="none" stroke={t1} strokeWidth={b.sw} strokeLinecap="round" />
        ))}
        {DECIDUOUS_BARK_HIGHLIGHTS.map((b, i) => (
          <path
            key={i}
            d={b.d}
            fill="none"
            stroke={b.tone === 1 ? t2 : t3}
            strokeWidth={b.sw}
            strokeLinecap="round"
            opacity={b.opacity}
          />
        ))}
        {isWinter &&
          WINTER_BRANCH_SNOW.map((s, i) => (
            <path key={i} d={s.d} fill="none" stroke="#FFFFFF" strokeWidth={s.sw} strokeLinecap="round" opacity={s.opacity} />
          ))}
      </g>
      {isSpring && (
        <g>
          {SPRING_LEAF_ACCENTS.map(([x, y, r], i) => (
            <path
              key={`sp-${i}`}
              d="M-12,0 Q0,-8 12,0 Q0,8 -12,0 Z"
              transform={`translate(${x},${y}) rotate(${r})`}
              fill={season.springGreen ?? '#7EC87A'}
            />
          ))}
          {SPRING_BLOSSOM_ACCENTS.map(([x, y], i) => (
            <g key={`bl-${i}`} transform={`translate(${x},${y})`}>
              <circle cx="0" cy="-5.5" r="4.8" fill="#FFFFFF" />
              <circle cx="5.2" cy="-1.7" r="4.8" fill="#FFFFFF" />
              <circle cx="3.2" cy="4.4" r="4.8" fill="#FFFFFF" />
              <circle cx="-3.2" cy="4.4" r="4.8" fill="#FFFFFF" />
              <circle cx="-5.2" cy="-1.7" r="4.8" fill="#FFFFFF" />
              <circle cx="0" cy="0" r="3" fill="#F29CB8" />
            </g>
          ))}
        </g>
      )}
      {isAutumn && (
        <g>
          {AUTUMN_FALLING_MAPLES.map(([x, y, r, col], i) => (
            <g key={`fl-${i}`} transform={`translate(${x},${y}) rotate(${r}) scale(0.18)`}>
              <path d={MAPLE_PATH} fill={col} opacity="0.9" />
            </g>
          ))}
        </g>
      )}
      {isWinter && (
        <g>
          {WINTER_SNOW_SPECKS.map(([x, y, r], i) => (
            <circle key={`sn-${i}`} cx={x} cy={y} r={r} fill="#FFFFFF" className="opacity-95 dark:opacity-55" />
          ))}
        </g>
      )}
    </g>
  )
}

export function ReadableSeasonalLeaf({
  text,
  authorName,
  x,
  y,
  rot = 0,
  nodeScale = 1,
  season,
  fill,
  border,
  onClick
}: {
  text: string
  authorName?: string
  x: number
  y: number
  rot?: number
  nodeScale?: number
  season: GratitudeSeasonConfig
  fill: string
  border: string
  onClick?: () => void
}) {
  const interactiveCls = onClick ? 'cursor-pointer transition-opacity hover:opacity-95' : ''
  const spec = computeShapeTextSpec(season.shape, text, authorName)
  const label = authorName?.trim() ? `${text} — ${authorName.trim()}` : text

  const renderText = () => (
    <>
      {spec.lines.map((ln, i) => (
        <text
          key={i}
          x={spec.textX}
          y={spec.lineYs[i]}
          textAnchor="middle"
          dominantBaseline="central"
          fill={GRATITUDE_INK}
          fontSize={spec.fontSize}
          fontWeight="800"
          className="select-none font-sans"
        >
          {ln}
        </text>
      ))}
      {spec.authorLine && spec.authorY !== null && (
        <text
          x={spec.textX}
          y={spec.authorY}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#635B4E"
          fontSize={spec.authorFontSize}
          fontWeight="700"
          fontStyle="italic"
          className="select-none font-sans"
        >
          {spec.authorLine}
        </text>
      )}
    </>
  )

  if (season.shape === 'ornament') {
    return (
      <g
        transform={`translate(${x}, ${y}) scale(${nodeScale})`}
        onClick={onClick}
        className={interactiveCls}
        role={onClick ? 'button' : undefined}
        aria-label={onClick ? label : undefined}
      >
        <circle cx="0" cy="-60" r="5" fill="none" stroke="#DFA330" strokeWidth="2.6" />
        <rect
          x="-11"
          y="-56"
          width="22"
          height="10"
          rx="3.5"
          fill="#E3AA3A"
          className="stroke-white dark:stroke-[#F5EFE6]"
          strokeWidth="2"
        />
        <circle cx="0" cy="0" r="52" className="fill-white dark:fill-[#F5EFE6]" />
        <circle cx="0" cy="0" r="48" fill={fill} stroke={border} strokeWidth="2.6" />
        <path
          d="M-30,-22 A36,36 0 0,1 -10,-35"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.72"
        />
        {renderText()}
      </g>
    )
  }

  if (season.shape === 'maple') {
    const tilt = rot * 0.6
    return (
      <g
        transform={`translate(${x}, ${y}) scale(${nodeScale}) rotate(${tilt})`}
        onClick={onClick}
        className={interactiveCls}
        role={onClick ? 'button' : undefined}
        aria-label={onClick ? label : undefined}
      >
        <path d="M0,43 Q-2,55 -6,62" fill="none" className="stroke-white dark:stroke-[#F5EFE6]" strokeWidth="9" strokeLinecap="round" />
        <path d="M0,43 Q-2,55 -6,62" fill="none" stroke={border} strokeWidth="4" strokeLinecap="round" />
        <path d={MAPLE_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7.5" strokeLinejoin="round" />
        <path d={MAPLE_PATH} fill={fill} stroke={border} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M0,42 L0,30 M0,37 L-11,30 M0,37 L11,30" fill="none" stroke={border} strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
        <g transform={`rotate(${-tilt})`}>{renderText()}</g>
      </g>
    )
  }

  if (season.shape === 'snowflake') {
    const tilt = rot * 0.4
    return (
      <g
        transform={`translate(${x}, ${y}) scale(${nodeScale}) rotate(${tilt})`}
        onClick={onClick}
        className={interactiveCls}
        role={onClick ? 'button' : undefined}
        aria-label={onClick ? label : undefined}
      >
        <path d={SNOWFLAKE_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7" strokeLinejoin="round" />
        <path d={SNOWFLAKE_PATH} fill={fill} stroke={border} strokeWidth="2.4" strokeLinejoin="round" />
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <line
            key={deg}
            x1="0"
            y1="-44"
            x2="0"
            y2="-54"
            transform={`rotate(${deg})`}
            stroke={border}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.65"
          />
        ))}
        <g transform={`rotate(${-tilt})`}>{renderText()}</g>
      </g>
    )
  }

  return (
    <g
      transform={`translate(${x}, ${y}) scale(${nodeScale}) rotate(${rot})`}
      onClick={onClick}
      className={interactiveCls}
      role={onClick ? 'button' : undefined}
      aria-label={onClick ? label : undefined}
    >
      <path d="M-74,12 Q-84,16 -92,24" fill="none" className="stroke-white dark:stroke-[#F5EFE6]" strokeWidth="9" strokeLinecap="round" />
      <path d="M-74,12 Q-84,16 -92,24" fill="none" stroke={border} strokeWidth="4" strokeLinecap="round" />
      <path d={LEAF_CARD_PATH} className="fill-white stroke-white dark:fill-[#F5EFE6] dark:stroke-[#F5EFE6]" strokeWidth="7" strokeLinejoin="round" />
      <path d={LEAF_CARD_PATH} fill={fill} stroke={border} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M-72,11 Q-56,7 -46,6" fill="none" stroke={border} strokeWidth="2" strokeLinecap="round" opacity="0.72" />
      <path d="M62,-1 Q73,-3 81,-4" fill="none" stroke={border} strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
      <g transform={`rotate(${-rot})`}>{renderText()}</g>
    </g>
  )
}
