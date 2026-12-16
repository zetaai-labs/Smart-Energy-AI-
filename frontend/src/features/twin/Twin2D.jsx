import { statusColor } from '../../lib/severity'
import { LAYOUT, LINKS } from './layout'

// 2D SVG plant map: each asset is drawn in its live status colour; click for details
export default function Twin2D({ assets, statuses, onSelect }) {
  const sx = (x) => (x + 9) * 44
  const sz = (z) => (z + 6) * 40
  return (
    <svg viewBox="0 0 900 470" className="h-full w-full">
      {LINKS.map(([a, b]) => {
        const p = LAYOUT[a]
        const q = LAYOUT[b]
        return <line key={a + b} x1={sx(p.x2 ?? p.x)} y1={sz(p.z)} x2={sx(q.x)} y2={sz(q.z)} stroke="#CBD5E1" strokeWidth="3" />
      })}
      {assets.map((a) => {
        const p = LAYOUT[a.id]
        if (!p) return null
        const c = statusColor(statuses[a.id])
        const crit = statuses[a.id] === 'critical'
        const common = { fill: `${c}1A`, stroke: c, strokeWidth: crit ? 3 : 2 }
        return (
          <g key={a.id} onClick={() => onSelect(a.id)} className="cursor-pointer" role="button" aria-label={a.name}>
            {p.shape === 'pipeline' ? (
              <rect x={sx(p.x)} y={sz(p.z) - 10} width={sx(p.x2) - sx(p.x)} height="20" rx="10" {...common} />
            ) : p.shape === 'pump' ? (
              <circle cx={sx(p.x)} cy={sz(p.z)} r="26" {...common} />
            ) : (
              <rect x={sx(p.x) - 40} y={sz(p.z) - 26} width="80" height="52" rx="10" {...common} />
            )}
            <text x={p.shape === 'pipeline' ? (sx(p.x) + sx(p.x2)) / 2 : sx(p.x)} y={sz(p.z) + (p.shape === 'pipeline' ? 30 : 44)} textAnchor="middle" fill="#1E293B" fontSize="13" fontWeight="500">
              {a.id}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
