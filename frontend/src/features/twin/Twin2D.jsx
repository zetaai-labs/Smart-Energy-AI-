import { statusColor } from '../../lib/severity'
import { LAYOUT, LINKS } from './layout'

// 2D SVG plant map: fallback when WebGL is missing, or by choice
export default function Twin2D({ assets, statuses, onSelect }) {
  const sx = (x) => (x + 9) * 44
  const sz = (z) => (z + 6) * 40
  return (
    <svg viewBox="0 0 900 470" className="h-full w-full">
      <defs>
        <pattern id="grid2d" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M22 0H0V22" fill="none" stroke="rgba(255,255,255,0.04)" />
        </pattern>
      </defs>
      <rect width="900" height="470" fill="url(#grid2d)" />
      {LINKS.map(([a, b]) => {
        const p = LAYOUT[a]
        const q = LAYOUT[b]
        return <line key={a + b} x1={sx(p.x2 ?? p.x)} y1={sz(p.z)} x2={sx(q.x)} y2={sz(q.z)} stroke="#334155" strokeWidth="3" strokeDasharray="6 5" />
      })}
      {assets.map((a) => {
        const p = LAYOUT[a.id]
        if (!p) return null
        const c = statusColor(statuses[a.id])
        const crit = statuses[a.id] === 'critical'
        const common = { fill: `${c}22`, stroke: c, strokeWidth: 2, style: { filter: `drop-shadow(0 0 ${crit ? 10 : 5}px ${c})` } }
        return (
          <g key={a.id} onClick={() => onSelect(a.id)} className="cursor-pointer" role="button" aria-label={a.name}>
            {p.shape === 'pipeline' ? (
              <rect x={sx(p.x)} y={sz(p.z) - 10} width={sx(p.x2) - sx(p.x)} height="20" rx="10" {...common} />
            ) : p.shape === 'pump' ? (
              <circle cx={sx(p.x)} cy={sz(p.z)} r="26" {...common} />
            ) : (
              <rect x={sx(p.x) - 40} y={sz(p.z) - 26} width="80" height="52" rx="10" {...common} />
            )}
            {crit && (
              <circle cx={p.shape === 'pipeline' ? (sx(p.x) + sx(p.x2)) / 2 : sx(p.x)} cy={sz(p.z)} r="34" fill="none" stroke={c} strokeWidth="2" className="blink" />
            )}
            <text x={p.shape === 'pipeline' ? (sx(p.x) + sx(p.x2)) / 2 : sx(p.x)} y={sz(p.z) + (p.shape === 'pipeline' ? 30 : 44)} textAnchor="middle" fill="#E2E8F0" fontSize="13" fontFamily="JetBrains Mono Variable, monospace">
              {a.id}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
