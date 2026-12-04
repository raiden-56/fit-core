// 3D hero: a dark gym floor with floating dumbbells, kettlebells and weight plates,
// lime particle dust and gentle mouse parallax. Loaded lazily; skipped for reduced-motion users.
import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Grid, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';

const LIME = '#c6ff4d';
const STEEL = { color: '#2b3444', metalness: 0.85, roughness: 0.28 };
const CHROME = { color: '#c9d1dc', metalness: 1, roughness: 0.18 };

function Dumbbell({ scale = 1, accent = false, ...props }) {
  return (
    <group scale={scale} {...props}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.07, 0.07, 1.6, 24]} /><meshStandardMaterial {...CHROME} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.55, 0, 0]}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[s * i * 0.11, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.38 - i * 0.06, 0.38 - i * 0.06, 0.1, 40]} />
              <meshStandardMaterial {...(accent && i === 0 ? { color: LIME, metalness: 0.3, roughness: 0.35, emissive: LIME, emissiveIntensity: 0.15 } : STEEL)} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Kettlebell({ scale = 1, ...props }) {
  return (
    <group scale={scale} {...props}>
      <mesh castShadow><sphereGeometry args={[0.5, 40, 40]} /><meshStandardMaterial color="#1c2330" metalness={0.6} roughness={0.35} /></mesh>
      <mesh position={[0, 0.5, 0]} castShadow><torusGeometry args={[0.3, 0.07, 16, 40, Math.PI]} /><meshStandardMaterial color="#1c2330" metalness={0.6} roughness={0.35} /></mesh>
      <mesh position={[0, -0.05, 0.47]}><circleGeometry args={[0.14, 32]} /><meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={0.4} /></mesh>
    </group>
  );
}

function Plate({ scale = 1, ...props }) {
  return (
    <group scale={scale} {...props}>
      <mesh castShadow><torusGeometry args={[0.55, 0.18, 24, 64]} /><meshStandardMaterial color="#202938" metalness={0.5} roughness={0.4} /></mesh>
      <mesh><torusGeometry args={[0.55, 0.02, 8, 64]} /><meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={0.6} /></mesh>
    </group>
  );
}

function Particles({ count }) {
  const ref = useRef();
  const positions = useMemo(() => {
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { p[i * 3] = (Math.random() - 0.5) * 18; p[i * 3 + 1] = Math.random() * 8 - 1; p[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2; }
    return p;
  }, [count]);
  useFrame((_, d) => { if (ref.current) ref.current.rotation.y += d * 0.02; });
  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial size={0.035} color={LIME} transparent opacity={0.7} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function Rig({ children }) {
  const group = useRef();
  useFrame((state) => {
    if (!group.current) return;
    // Smooth parallax toward the pointer.
    group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, state.pointer.x * 0.18, 0.05);
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, -state.pointer.y * 0.08, 0.05);
  });
  return <group ref={group}>{children}</group>;
}

function Spinner({ speed = 0.3, children, ...props }) {
  const ref = useRef();
  useFrame((_, d) => { if (ref.current) ref.current.rotation.y += d * speed; });
  return <group ref={ref} {...props}>{children}</group>;
}

export default function HeroScene({ mobile = false }) {
  return (
    <Canvas shadows={!mobile} dpr={mobile ? [1, 1.25] : [1, 1.75]} camera={{ position: [0, 1.4, 7.5], fov: 42 }} gl={{ antialias: !mobile, powerPreference: 'high-performance' }} aria-hidden>
      <color attach="background" args={['#101827']} />
      <fog attach="fog" args={['#101827', 8, 18]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 6, 4]} intensity={1.6} castShadow={!mobile} shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-4, 2, 2]} intensity={18} color={LIME} distance={10} />
      <pointLight position={[4, 1, -2]} intensity={10} color="#38bdf8" distance={10} />
      <Rig>
        <Float speed={1.6} rotationIntensity={0.6} floatIntensity={1.2}><Spinner speed={0.35} position={[2.4, 1.2, 0]} rotation={[0.3, 0, 0.4]}><Dumbbell scale={1.25} accent /></Spinner></Float>
        <Float speed={1.2} rotationIntensity={0.8} floatIntensity={1.4}><Kettlebell position={[-2.7, 0.6, 0.6]} scale={0.95} /></Float>
        {!mobile && <Float speed={2} rotationIntensity={1.2} floatIntensity={1}><Plate position={[-1.3, 2.6, -1.8]} rotation={[0.5, 0.6, 0]} scale={0.9} /></Float>}
        <Float speed={1.4} rotationIntensity={0.7} floatIntensity={0.8}><Dumbbell position={[0.6, -0.1, 1.6]} rotation={[0.2, -0.6, -0.2]} scale={0.7} /></Float>
        {!mobile && <Float speed={1.8} rotationIntensity={1} floatIntensity={1.3}><Plate position={[3.6, -0.2, -2.2]} rotation={[1.1, 0.2, 0.3]} scale={0.6} /></Float>}
        <Particles count={mobile ? 250 : 700} />
      </Rig>
      <Grid position={[0, -1.2, 0]} args={[30, 30]} cellSize={0.6} cellThickness={0.6} cellColor="#243045" sectionSize={3} sectionThickness={1} sectionColor="#3b4a61" fadeDistance={16} fadeStrength={1.4} infiniteGrid />
      {!mobile && <ContactShadows position={[0, -1.19, 0]} opacity={0.5} scale={14} blur={2.4} far={4} />}
    </Canvas>
  );
}
