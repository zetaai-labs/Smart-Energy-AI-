import { useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { statusColor } from '../../lib/severity'
import { LAYOUT, LINKS } from './layout'

function Glow({ color, status, children, onClick, hovered, setHovered, id }) {
  const mat = useRef()
  useFrame(({ clock }) => {
    if (!mat.current) return
    const base = status === 'ok' ? 0.35 : 0.8
    mat.current.emissiveIntensity = status === 'critical' ? base + Math.sin(clock.elapsedTime * 6) * 0.6 + 0.4 : base + (hovered ? 0.4 : 0)
  })
  return (
    <group
      onClick={(e) => {
        e.stopPropagation()
        onClick(id)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(id)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(null)
        document.body.style.cursor = ''
      }}
    >
      {children(<meshStandardMaterial ref={mat} color="#1e293b" emissive={color} emissiveIntensity={0.4} metalness={0.6} roughness={0.35} />)}
    </group>
  )
}

function AssetMesh({ asset, status, onSelect, hovered, setHovered }) {
  const p = LAYOUT[asset.id]
  if (!p) return null
  const color = statusColor(status)
  const props = { color, status, onClick: onSelect, hovered: hovered === asset.id, setHovered, id: asset.id }
  let body
  let labelY = 2.2
  if (p.shape === 'pump') {
    body = (m) => (
      <group position={[p.x, 0, p.z]}>
        <mesh position={[0, 0.7, 0]} castShadow><cylinderGeometry args={[0.7, 0.8, 1.4, 32]} />{m}</mesh>
        <mesh position={[0.9, 0.5, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.25, 0.25, 0.8, 16]} />{m}</mesh>
      </group>
    )
  } else if (p.shape === 'motor') {
    body = (m) => (
      <group position={[p.x, 0, p.z]}>
        <mesh position={[0, 0.6, 0]} castShadow><boxGeometry args={[1.8, 1.2, 1.2]} />{m}</mesh>
        <mesh position={[1.2, 0.6, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.2, 0.2, 0.7, 16]} />{m}</mesh>
      </group>
    )
  } else if (p.shape === 'compressor') {
    labelY = 2.8
    body = (m) => (
      <group position={[p.x, 0, p.z]}>
        <mesh position={[0, 0.9, 0]} castShadow><boxGeometry args={[2.6, 1.8, 1.8]} />{m}</mesh>
        <mesh position={[0, 2.05, 0]}><cylinderGeometry args={[0.4, 0.4, 0.5, 24]} />{m}</mesh>
      </group>
    )
  } else if (p.shape === 'heat_exchanger') {
    body = (m) => (
      <group position={[p.x, 0, p.z]}>
        <mesh position={[0, 0.9, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.75, 0.75, 3.2, 32]} />{m}</mesh>
        <mesh position={[-1, 0.3, 0]}><boxGeometry args={[0.3, 0.6, 1]} />{m}</mesh>
        <mesh position={[1, 0.3, 0]}><boxGeometry args={[0.3, 0.6, 1]} />{m}</mesh>
      </group>
    )
  } else {
    labelY = 1.4
    const len = p.x2 - p.x
    body = (m) => (
      <group position={[(p.x + p.x2) / 2, 0.45, p.z]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.32, 0.32, len, 24]} />{m}</mesh>
        {[-len / 2, len / 2].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.45, 0.45, 0.25, 24]} />{m}</mesh>
        ))}
      </group>
    )
  }
  const lx = p.shape === 'pipeline' ? (p.x + p.x2) / 2 : p.x
  return (
    <>
      <Glow {...props}>{body}</Glow>
      <Html position={[lx, labelY, p.z]} center distanceFactor={14} zIndexRange={[10, 0]}>
        <div className="pointer-events-none whitespace-nowrap rounded-md border border-white/10 bg-black/60 px-1.5 py-0.5 font-mono text-[11px] text-white" style={{ borderColor: `${color}88` }}>
          <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full" style={{ background: color }} />
          {asset.id}
        </div>
      </Html>
    </>
  )
}

function Links() {
  return LINKS.map(([a, b]) => {
    const p = LAYOUT[a]
    const q = LAYOUT[b]
    const x1 = p.x2 ?? p.x
    const x2 = q.x
    const dx = x2 - x1
    const dz = q.z - p.z
    const len = Math.hypot(dx, dz)
    return (
      <mesh key={a + b} position={[(x1 + x2) / 2, 0.25, (p.z + q.z) / 2]} rotation={[0, -Math.atan2(dz, dx), Math.PI / 2]}>
        <cylinderGeometry args={[0.08, 0.08, len, 8]} />
        <meshStandardMaterial color="#334155" emissive="#22D3EE" emissiveIntensity={0.15} />
      </mesh>
    )
  })
}

export default function Twin3D({ assets, statuses, onSelect }) {
  const [hovered, setHovered] = useState(null)
  return (
    <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: [2, 11, 15], fov: 45 }} onPointerMissed={() => setHovered(null)}>
      <color attach="background" args={['#070B14']} />
      <fog attach="fog" args={['#070B14', 22, 42]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[8, 14, 6]} intensity={1.1} castShadow />
      <pointLight position={[-6, 6, -6]} intensity={30} color="#22D3EE" />
      <gridHelper args={[40, 40, '#0e7490', '#1e293b']} position={[0, 0.001, 0]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#0B1120" />
      </mesh>
      <Links />
      {assets.map((a) => (
        <AssetMesh key={a.id} asset={a} status={statuses[a.id]} onSelect={onSelect} hovered={hovered} setHovered={setHovered} />
      ))}
      <OrbitControls enablePan maxPolarAngle={Math.PI / 2.15} minDistance={6} maxDistance={32} target={[1.5, 0, 0.5]} autoRotate={false} />
    </Canvas>
  )
}
