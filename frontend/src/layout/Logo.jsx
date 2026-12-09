export default function Logo({ size = 28, glow = false }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" style={glow ? { filter: 'drop-shadow(0 0 12px rgba(34,211,238,0.7))' } : undefined}>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#22D3EE" />
            <stop offset="1" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
        <path d="M16 2 L28 9 V23 L16 30 L4 23 V9 Z" fill="none" stroke="url(#lg)" strokeWidth="2" />
        <path d="M16 8 C12 13 11 16 11 18.5 A5 5 0 0 0 21 18.5 C21 16 20 13 16 8 Z" fill="url(#lg)" />
      </svg>
    </span>
  )
}
