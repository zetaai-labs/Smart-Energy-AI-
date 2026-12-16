// Simple flat mark: a blue rounded square with a drop
// eslint-disable-next-line no-unused-vars
export default function Logo({ size = 28, glow = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#6366F1" />
      <path d="M16 7 C12.5 12 11 15 11 18 A5 5 0 0 0 21 18 C21 15 19.5 12 16 7 Z" fill="#fff" />
    </svg>
  )
}
