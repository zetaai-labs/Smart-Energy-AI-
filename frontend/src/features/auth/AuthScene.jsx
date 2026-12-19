// Background of the log in and sign up pages: soft sky, clouds, envelopes, a paper plane and
// a rocket. Plain inline SVG, no images to load and no animation.

function Cloud({ className }) {
  return (
    <svg viewBox="0 -12 200 102" className={`absolute ${className}`}>
      <path d="M30 90a30 30 0 0 1 4-59.7A44 44 0 0 1 116 22a34 34 0 0 1 50 22 24 24 0 0 1 4 46Z" fill="url(#auth-cloud)" />
    </svg>
  )
}

function Envelope({ className }) {
  return (
    <svg viewBox="0 0 90 70" className={`absolute drop-shadow-lg ${className}`}>
      <g transform="rotate(-10 45 40)">
        <rect x="10" y="18" width="62" height="42" rx="5" fill="#F4F8FF" stroke="#C5D6F5" />
        <path d="M12 58 34 38M70 58 48 38" stroke="#C5D6F5" strokeWidth="1.5" />
        <path d="M11 21 37 42q4 3 8 0L71 21" fill="#fff" stroke="#A9C1EE" strokeWidth="1.5" strokeLinejoin="round" />
      </g>
      <circle cx="72" cy="16" r="10" fill="#FB8C3C" />
      <text x="72" y="20" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">1</text>
    </svg>
  )
}

export function Rocket({ className }) {
  return (
    <svg viewBox="0 0 120 120" className={`absolute drop-shadow-xl ${className}`} aria-hidden>
      <defs>
        <linearGradient id="rk-body" x1="0" x2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#C9DCFB" /></linearGradient>
        <linearGradient id="rk-blue" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#5AA2FA" /><stop offset="1" stopColor="#1F5FD6" /></linearGradient>
        <linearGradient id="rk-fire" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#FFC24D" /><stop offset="1" stopColor="#F9703E" stopOpacity="0.2" /></linearGradient>
      </defs>
      <g transform="rotate(42 60 60)">
        <path d="M50 84q-6 16 10 32 16-16 10-32Z" fill="url(#rk-fire)" />
        <path d="M44 54 28 72q-4 5-2 16l19-10ZM76 54l16 18q4 5 2 16L75 78Z" fill="url(#rk-blue)" />
        <path d="M60 4c14 12 21 30 18 56l-5 24H47l-5-24C39 34 46 16 60 4Z" fill="url(#rk-body)" />
        <path d="M60 4c7 6 12 13 15 22H45C48 17 53 10 60 4Z" fill="url(#rk-blue)" />
        <circle cx="60" cy="45" r="11" fill="#2F6FE0" /><circle cx="60" cy="45" r="7" fill="#BFE0FF" />
        <rect x="46" y="80" width="28" height="7" rx="3" fill="#F9853E" />
      </g>
    </svg>
  )
}

const SPARKLES = [[12, 16, 14], [30, 6, 18], [70, 9, 14], [90, 44, 18], [7, 60, 18], [17, 78, 12], [84, 78, 12], [95, 20, 10]]

export default function AuthScene() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden
      style={{ background: 'linear-gradient(160deg, #EDF2FC 0%, #E3ECFB 45%, #D3E2FA 100%)' }}>
      <svg width="0" height="0" className="absolute">
        <defs>
          <linearGradient id="auth-cloud" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0.35" /></linearGradient>
        </defs>
      </svg>
      {/* soft circles */}
      <span className="absolute -left-24 top-[38%] h-96 w-96 rounded-full bg-[#A9C6F7]/45 blur-2xl" />
      <span className="absolute left-[8%] top-[22%] h-64 w-64 rounded-full bg-white/60 blur-xl" />
      <span className="absolute -right-20 top-[30%] h-[26rem] w-[26rem] rounded-full bg-[#9DBDF6]/45 blur-2xl" />
      <span className="absolute bottom-[-8rem] left-[35%] h-80 w-80 rounded-full bg-[#B9CFF8]/60 blur-2xl" />
      {/* dashed flight paths */}
      <svg viewBox="0 0 1000 700" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <g fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="6 8" opacity="0.9">
          <path d="M-20 560C120 720 260 520 420 640S760 700 1020 420" />
          <path d="M60 170C140 60 260 120 330 40" />
          <path d="M1010 120C900 160 930 300 1010 330" />
        </g>
      </svg>
      <Cloud className="-left-10 bottom-[16%] w-56" />
      <Cloud className="bottom-[-1rem] left-[10%] w-80" />
      <Cloud className="-right-8 top-[42%] w-64" />
      <Cloud className="bottom-[2%] right-[6%] w-72" />
      <Cloud className="right-[12%] top-[6%] w-40 opacity-60" />
      {SPARKLES.map(([x, y, size]) => (
        <svg key={`${x}-${y}`} viewBox="0 0 20 20" width={size} height={size} className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
          <path d="M10 0q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10Z" fill="#fff" stroke="#A9C1EE" strokeWidth="0.5" />
        </svg>
      ))}
    </div>
  )
}

// Envelopes and the plane are placed around the card, so they stay next to it on any screen
export function AroundCard() {
  return (
    <div className="pointer-events-none hidden sm:block" aria-hidden>
      <Envelope className="-left-[4.5rem] top-10 w-24" />
      <Envelope className="-right-[4.2rem] bottom-2 w-24" />
      <Rocket className="-right-[4.5rem] -top-14 w-32" />
      <svg viewBox="0 0 70 60" className="absolute -right-28 bottom-36 w-16 drop-shadow-lg">
        <path d="M2 30 66 4 46 54 32 38Z" fill="#fff" stroke="#BCD0F3" strokeLinejoin="round" />
        <path d="M66 4 32 38l-2 16 8-10Z" fill="#CFDFFA" stroke="#BCD0F3" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
