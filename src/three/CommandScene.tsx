import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdaptiveDpr } from '@react-three/drei';
import * as THREE from 'three';

export type SceneState = 'ACTIVE' | 'COMPLETE' | 'NEUTRAL' | 'WARNING';

const STATE_COLOR: Record<SceneState, string> = {
  ACTIVE: '#55D6E8',
  COMPLETE: '#50C99A',
  NEUTRAL: '#6F8FD8',
  WARNING: '#55D6E8',
};
const WARN = new THREE.Color('#F3B94F');
const SPEED: Record<SceneState, number> = { ACTIVE: 1, COMPLETE: 0.35, NEUTRAL: 0.45, WARNING: 0.8 };

interface Props {
  state: SceneState;
  progress: number; // 0..1
  reduced: boolean;
  lowPower: boolean;
  running: boolean;
  hero?: boolean;
}

export default function CommandScene({ state, progress, reduced, lowPower, running, hero }: Props) {
  return (
    <Canvas
      camera={{ position: [0, 2.9, 7.2], fov: 38, near: 0.1, far: 60 }}
      dpr={lowPower ? [1, 1.25] : [1, 1.75]}
      gl={{ antialias: !lowPower, alpha: true, powerPreference: lowPower ? 'low-power' : 'high-performance' }}
      frameloop={running && !reduced ? 'always' : 'demand'}
      style={{ background: 'transparent' }}
    >
      <AdaptiveDpr pixelated={false} />
      <fog attach="fog" args={['#070B12', 9, 20]} />
      <ambientLight intensity={0.35} />
      <pointLight position={[3, 4, 3]} intensity={18} color="#55D6E8" distance={14} />
      <pointLight position={[-4, -1, 2]} intensity={10} color="#4C83F5" distance={12} />
      <directionalLight position={[0, 6, 2]} intensity={0.4} />
      <Fit hero={hero}>
        <Rig reduced={reduced}>
          <Compass state={state} progress={progress} reduced={reduced} />
          <Ship state={state} reduced={reduced} />
        </Rig>
      </Fit>
      <Particles count={lowPower ? 220 : 650} reduced={reduced} />
      <GroundGrid />
    </Canvas>
  );
}

/** Масштабирует сцену так, чтобы орбита корабля помещалась в кадр при любой ширине */
function Fit({ children, hero }: { children: React.ReactNode; hero?: boolean }) {
  const { viewport } = useThree();
  if (hero) {
    const wide = viewport.width / viewport.height > 1.15;
    if (wide) {
      const s = Math.min(1.2, viewport.height / 4.4, (viewport.width * 0.55) / 6.8);
      return (
        <group scale={s} position={[viewport.width * 0.2, -0.1, 0]}>
          {children}
        </group>
      );
    }
    const s = Math.min(1, viewport.width / 6.4);
    return (
      <group scale={s} position={[0, viewport.height * 0.08, 0]}>
        {children}
      </group>
    );
  }
  const s = Math.min(1.25, viewport.width / 6.6, viewport.height / 4.2);
  return <group scale={s}>{children}</group>;
}

/** Плавный наклон всей сцены за курсором */
function Rig({ children, reduced }: { children: React.ReactNode; reduced: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const { pointer } = useThree();
  useFrame((_, dt) => {
    if (!ref.current) return;
    const k = 1 - Math.pow(0.001, dt);
    const scroll = typeof window !== 'undefined' ? Math.min(1, window.scrollY / Math.max(1, window.innerHeight)) : 0;
    const tx = reduced ? 0 : -pointer.y * 0.18 + scroll * 0.55;
    const ty = reduced ? 0 : pointer.x * 0.32 + scroll * 0.6;
    ref.current.rotation.x += (tx - ref.current.rotation.x) * k * 0.6;
    ref.current.rotation.y += (ty - ref.current.rotation.y) * k * 0.6;
  });
  return <group ref={ref}>{children}</group>;
}

function useStateColor(state: SceneState) {
  const color = useRef(new THREE.Color(STATE_COLOR[state]));
  const target = useMemo(() => new THREE.Color(STATE_COLOR[state]), [state]);
  return { color, target };
}

function Compass({ state, progress, reduced }: { state: SceneState; progress: number; reduced: boolean }) {
  const { color, target } = useStateColor(state);
  const ringA = useRef<THREE.Mesh>(null);
  const ringB = useRef<THREE.Mesh>(null);
  const ringC = useRef<THREE.Mesh>(null);
  const dial = useRef<THREE.Group>(null);
  const needle = useRef<THREE.Group>(null);
  const gyro = useRef<THREE.Mesh>(null);
  const ticks = useRef<THREE.InstancedMesh>(null);
  const mats = useRef<THREE.MeshStandardMaterial[]>([]);
  const lineMats = useRef<THREE.LineBasicMaterial[]>([]);
  const warnMat = useRef<THREE.MeshStandardMaterial>(null);
  const progressMat = useRef<THREE.MeshStandardMaterial>(null);
  const progressVal = useRef(0);

  const addMat = (m: THREE.MeshStandardMaterial | null) => {
    if (m && !mats.current.includes(m)) mats.current.push(m);
  };
  const addLineMat = (m: THREE.LineBasicMaterial | null) => {
    if (m && !lineMats.current.includes(m)) lineMats.current.push(m);
  };

  // Деления шкалы (instanced)
  const TICKS = 72;
  const tickMatrices = useMemo(() => {
    const arr: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    for (let i = 0; i < TICKS; i++) {
      const a = (i / TICKS) * Math.PI * 2;
      const major = i % 6 === 0;
      const len = major ? 0.22 : 0.1;
      const r = 2.08 - len / 2;
      o.position.set(Math.cos(a) * r, 0.01, Math.sin(a) * r);
      o.rotation.set(0, -a, 0);
      o.scale.set(len, 1, major ? 1.6 : 1);
      o.updateMatrix();
      arr.push(o.matrix.clone());
    }
    return arr;
  }, []);

  // Координатные линии: радиальные лучи + окружности
  const radial = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r0 = i % 4 === 0 ? 0.25 : 0.7;
      pts.push(Math.cos(a) * r0, 0, Math.sin(a) * r0, Math.cos(a) * 1.85, 0, Math.sin(a) * 1.85);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);

  const circles = useMemo(
    () =>
      [0.7, 1.3, 1.85, 3.55].map((r) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 128; i++) {
          const a = (i / 128) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
        }
        return new THREE.BufferGeometry().setFromPoints(pts);
      }),
    [],
  );

  const progressGeo = useMemo(() => {
    const arc = Math.max(0.0001, Math.min(1, progress)) * Math.PI * 2;
    return new THREE.TorusGeometry(2.3, 0.018, 6, 160, arc);
  }, [progress]);

  const needleGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.11, 1.5, 4, 1);
    g.translate(0, 0.75, 0);
    return g;
  }, []);

  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [state, progress, reduced, invalidate]);

  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    const speed = reduced ? 0 : SPEED[state];
    const k = reduced ? 1 : 1 - Math.pow(0.02, dt);
    color.current.lerp(target, k);
    for (const m of mats.current) m.emissive.copy(color.current);
    for (const m of lineMats.current) m.color.copy(color.current);

    // Кольца
    const aligned = state === 'COMPLETE';
    if (ringA.current) {
      ringA.current.rotation.z += dt * 0.25 * speed;
      const tx = aligned ? Math.PI / 2 : Math.PI / 2 + 0.35;
      ringA.current.rotation.x += (tx - ringA.current.rotation.x) * k;
    }
    if (ringB.current) {
      ringB.current.rotation.y += dt * 0.18 * speed;
      const tx = aligned ? Math.PI / 2 : 1.1;
      ringB.current.rotation.x += (tx - ringB.current.rotation.x) * k;
    }
    if (ringC.current) {
      ringC.current.rotation.z -= dt * 0.12 * speed;
      const tz = aligned ? 0 : 0.5;
      ringC.current.rotation.y += (tz - ringC.current.rotation.y) * k;
    }
    if (dial.current) dial.current.rotation.y += dt * 0.04 * speed;
    if (gyro.current) {
      gyro.current.rotation.x += dt * 0.3 * speed;
      gyro.current.rotation.y += dt * 0.2 * speed;
    }
    // Стрелка компаса
    if (needle.current) {
      let heading = 0;
      if (state === 'ACTIVE') heading = Math.sin(t * 0.5) * 0.35 + Math.sin(t * 1.3) * 0.05;
      else if (state === 'NEUTRAL') heading = Math.sin(t * 0.2) * 0.9;
      else if (state === 'WARNING') heading = Math.sin(t * 0.7) * 0.25;
      if (reduced) heading = 0;
      needle.current.rotation.y += (heading - needle.current.rotation.y) * k * 0.5;
    }
    // Предупреждение: мягкая пульсация янтарного кольца
    if (warnMat.current) {
      const on = state === 'WARNING' ? 1 : 0;
      const pulse = reduced ? 0.7 : 0.55 + Math.sin(t * 1.6) * 0.25;
      warnMat.current.opacity += (on * pulse - warnMat.current.opacity) * k;
      warnMat.current.emissiveIntensity = 1.2 * warnMat.current.opacity;
    }
    if (progressMat.current) {
      progressVal.current += (1 - progressVal.current) * k;
      progressMat.current.opacity = 0.9 * progressVal.current;
    }
  });

  return (
    <group position={[0, -0.15, 0]}>
      {/* Основание */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[2.2, 96]} />
        <meshStandardMaterial color="#0b1420" metalness={0.6} roughness={0.55} transparent opacity={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.12, 2.2, 128]} />
        <meshStandardMaterial ref={addMat} color="#0d1420" emissiveIntensity={0.8} />
      </mesh>

      <group ref={dial}>
        <instancedMesh ref={ticks} args={[undefined, undefined, TICKS]} onUpdate={(m) => {
          tickMatrices.forEach((mat, i) => m.setMatrixAt(i, mat));
          m.instanceMatrix.needsUpdate = true;
        }}>
          <boxGeometry args={[1, 0.01, 0.012]} />
          <meshStandardMaterial ref={addMat} color="#0d1420" emissiveIntensity={0.9} />
        </instancedMesh>
        <lineSegments geometry={radial}>
          <lineBasicMaterial ref={addLineMat} transparent opacity={0.18} />
        </lineSegments>
        {/* Кардинальные метки */}
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.sin(a) * 2.45, 0.02, -Math.cos(a) * 2.45]} rotation={[-Math.PI / 2, 0, -a]}>
              <coneGeometry args={[0.07, 0.18, 3]} />
              <meshStandardMaterial ref={i === 0 ? addMat : undefined} color={i === 0 ? '#0d1420' : '#243346'} emissiveIntensity={i === 0 ? 1.4 : 0} />
            </mesh>
          );
        })}
      </group>

      {circles.map((g, i) => (
        <lineLoop key={i} geometry={g}>
          <lineBasicMaterial ref={addLineMat} transparent opacity={i === 3 ? 0.1 : 0.22} />
        </lineLoop>
      ))}

      {/* Прогресс дня */}
      <mesh geometry={progressGeo} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} position={[0, 0.03, 0]}>
        <meshStandardMaterial ref={progressMat} color="#000" emissive="#50C99A" emissiveIntensity={1.6} transparent opacity={0} />
      </mesh>

      {/* Навигационные кольца */}
      <mesh ref={ringA} rotation={[Math.PI / 2 + 0.35, 0, 0]} position={[0, 0.9, 0]}>
        <torusGeometry args={[2.6, 0.012, 8, 180]} />
        <meshStandardMaterial ref={addMat} color="#0d1420" emissiveIntensity={1.1} transparent opacity={0.9} />
      </mesh>
      <mesh ref={ringB} rotation={[1.1, 0, 0]} position={[0, 0.9, 0]}>
        <torusGeometry args={[2.25, 0.008, 8, 160]} />
        <meshStandardMaterial ref={addMat} color="#0d1420" emissiveIntensity={0.7} transparent opacity={0.7} />
      </mesh>
      <mesh ref={ringC} rotation={[0, 0.5, 0]} position={[0, 0.9, 0]}>
        <torusGeometry args={[2.95, 0.006, 6, 200]} />
        <meshStandardMaterial ref={addMat} color="#0d1420" emissiveIntensity={0.5} transparent opacity={0.6} />
      </mesh>
      {/* Кольцо предупреждения */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <torusGeometry args={[2.42, 0.02, 6, 160]} />
        <meshStandardMaterial ref={warnMat} color="#000" emissive={WARN} emissiveIntensity={0} transparent opacity={0} />
      </mesh>

      {/* Гироскоп */}
      <mesh ref={gyro} position={[0, 0.9, 0]}>
        <icosahedronGeometry args={[0.55, 1]} />
        <meshStandardMaterial ref={addMat} color="#0d1420" emissiveIntensity={0.35} wireframe transparent opacity={0.35} />
      </mesh>

      {/* Стрелка */}
      <group ref={needle} position={[0, 0.12, 0]}>
        <mesh geometry={needleGeo} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.35]}>
          <meshStandardMaterial ref={addMat} color="#0f2a33" metalness={0.5} roughness={0.3} emissiveIntensity={1.2} />
        </mesh>
        <mesh geometry={needleGeo} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.8, 0.35]}>
          <meshStandardMaterial color="#1b2b44" metalness={0.6} roughness={0.35} emissive="#4C83F5" emissiveIntensity={0.35} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.14, 0.14, 0.08, 24]} />
          <meshStandardMaterial color="#121e2e" metalness={0.8} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.05, 0]}>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshStandardMaterial ref={addMat} color="#000" emissiveIntensity={2} />
        </mesh>
      </group>
    </group>
  );
}

/** Абстрактный корабль, идущий по орбите */
function Ship({ state, reduced }: { state: SceneState; reduced: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const angle = useRef(0.6);
  const { color, target } = useStateColor(state);
  const edgeMat = useRef<THREE.LineBasicMaterial>(null);

  const { hull, edges } = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.5);
    s.lineTo(0.16, 0.05);
    s.lineTo(0.14, -0.35);
    s.lineTo(0.05, -0.42);
    s.lineTo(-0.05, -0.42);
    s.lineTo(-0.14, -0.35);
    s.lineTo(-0.16, 0.05);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    g.center();
    return { hull: g, edges: new THREE.EdgesGeometry(g, 20) };
  }, []);

  useFrame((st, dt) => {
    if (!ref.current) return;
    if (!reduced) angle.current += dt * 0.12 * SPEED[state];
    const r = 3.55;
    const a = angle.current;
    ref.current.position.set(Math.cos(a) * r, -0.15 + Math.sin(st.clock.elapsedTime * 0.8) * (reduced ? 0 : 0.04), Math.sin(a) * r);
    ref.current.rotation.set(-Math.PI / 2, 0, -a);
    color.current.lerp(target, reduced ? 1 : 1 - Math.pow(0.02, dt));
    if (edgeMat.current) edgeMat.current.color.copy(color.current);
  });

  return (
    <group ref={ref} scale={0.9}>
      <mesh geometry={hull}>
        <meshStandardMaterial color="#101b29" metalness={0.7} roughness={0.35} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial ref={edgeMat} transparent opacity={0.9} />
      </lineSegments>
    </group>
  );
}

function Particles({ count, reduced }: { count: number; reduced: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 3.6 + Math.random() * 4.5;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.55;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count]);
  useFrame((_, dt) => {
    if (ref.current && !reduced) ref.current.rotation.y += dt * 0.015;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial size={0.028} color="#7FDCEB" transparent opacity={0.55} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function GroundGrid() {
  const grid = useMemo(() => {
    const g = new THREE.GridHelper(16, 32, '#1d3a4a', '#13202e');
    const m = g.material as THREE.Material;
    m.transparent = true;
    m.opacity = 0.35;
    return g;
  }, []);
  return <primitive object={grid} position={[0, -1.25, 0]} />;
}
