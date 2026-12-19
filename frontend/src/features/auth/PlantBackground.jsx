import plantVideo from '../../assets/auth/plant.mp4'
import plantPoster from '../../assets/auth/plant.jpg'

const stillOnly = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Full-screen plant video behind the log in and sign up pages. The dark layer on top keeps the
// text readable. People who turned off animations in their system see the still picture.
export default function PlantBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-[#0B1220]" aria-hidden>
      {stillOnly ? (
        <img src={plantPoster} alt="" className="h-full w-full object-cover" />
      ) : (
        <video src={plantVideo} poster={plantPoster} autoPlay muted loop playsInline className="h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-[#0B1220]/10" />
      <div className="absolute inset-0 bg-linear-to-r from-[#0B1220]/40 via-transparent to-[#0B1220]/45" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-[#0B1220]/80 to-transparent" />
    </div>
  )
}
