import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

/**
 * 所有程序化家具严格遵守命名约定：
 * - 可贴图材质命名：Fabric、Wood、Body
 * - 非可贴图装饰/特殊材质命名：Metal、Glass、Chrome
 * - 原点均位于家具接触地面中心 (y = 0)
 */

function SofaNordicLinen() {
  return (
    <group name="sofa-nordic-linen">
      <RoundedBox args={[2.22, 0.08, 0.84]} radius={0.015} position={[0, 0.19, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#b2895f" roughness={0.55} metalness={0.03} />
      </RoundedBox>
      {[
        [-0.96, 0.08, 0.31, 0.08, 0.08],
        [0.96, 0.08, 0.31, -0.08, 0.08],
        [-0.96, 0.08, -0.31, 0.08, -0.08],
        [0.96, 0.08, -0.31, -0.08, -0.08],
      ].map(([x, y, z, rz, rx], idx) => (
        <mesh key={idx} position={[x, y, z]} rotation={[rx, 0, rz]} castShadow receiveShadow>
          <cylinderGeometry args={[0.024, 0.016, 0.17, 16]} />
          <meshStandardMaterial name="Wood" color="#9e764e" roughness={0.58} metalness={0.03} />
        </mesh>
      ))}
      {[-0.67, 0, 0.67].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[0.65, 0.18, 0.78]}
          radius={0.055}
          smoothness={4}
          position={[x, 0.31, 0.04]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial name="Fabric" color="#d4cab8" roughness={0.86} metalness={0.02} />
        </RoundedBox>
      ))}
      <RoundedBox
        args={[2.24, 0.42, 0.16]}
        radius={0.05}
        smoothness={4}
        position={[0, 0.5, -0.35]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial name="Fabric" color="#c8beac" roughness={0.88} metalness={0.02} />
      </RoundedBox>
      {[-0.66, 0, 0.66].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[0.63, 0.38, 0.16]}
          radius={0.06}
          smoothness={4}
          position={[x, 0.57, -0.24]}
          rotation={[-0.14, 0, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial name="Fabric" color="#dcd3c3" roughness={0.85} metalness={0.02} />
        </RoundedBox>
      ))}
      {[-1.06, 1.06].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[0.15, 0.39, 0.86]}
          radius={0.05}
          smoothness={4}
          position={[x, 0.42, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial name="Fabric" color="#ccc2b0" roughness={0.87} metalness={0.02} />
        </RoundedBox>
      ))}
      <RoundedBox
        args={[0.32, 0.32, 0.11]}
        radius={0.045}
        position={[-0.84, 0.54, -0.08]}
        rotation={[-0.18, 0.36, -0.08]}
        castShadow
      >
        <meshStandardMaterial name="Fabric" color="#b67d5e" roughness={0.84} />
      </RoundedBox>
      <RoundedBox
        args={[0.28, 0.28, 0.1]}
        radius={0.045}
        position={[0.85, 0.53, -0.06]}
        rotation={[-0.16, -0.32, 0.08]}
        castShadow
      >
        <meshStandardMaterial name="Fabric" color="#8c9a8d" roughness={0.84} />
      </RoundedBox>
    </group>
  )
}

function SofaModularBoucle() {
  return (
    <group name="sofa-modular-boucle">
      <RoundedBox args={[2.28, 0.08, 0.88]} radius={0.02} position={[0, 0.04, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Body" color="#47433e" roughness={0.78} />
      </RoundedBox>
      {[-0.56, 0.56].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[1.08, 0.28, 0.94]}
          radius={0.11}
          smoothness={5}
          position={[x, 0.22, 0.03]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial name="Fabric" color="#ece6dc" roughness={0.93} />
        </RoundedBox>
      ))}
      {[-0.56, 0.56].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[1.06, 0.36, 0.28]}
          radius={0.12}
          smoothness={5}
          position={[x, 0.5, -0.32]}
          rotation={[-0.1, 0, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial name="Fabric" color="#e6dfd4" roughness={0.93} />
        </RoundedBox>
      ))}
      {[-1.12, 1.12].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[0.26, 0.44, 0.94]}
          radius={0.11}
          smoothness={5}
          position={[x, 0.31, 0.01]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial name="Fabric" color="#e8e1d6" roughness={0.93} />
        </RoundedBox>
      ))}
      <RoundedBox
        args={[0.52, 0.22, 0.14]}
        radius={0.06}
        position={[-0.54, 0.45, -0.1]}
        rotation={[-0.22, 0.1, 0]}
        castShadow
      >
        <meshStandardMaterial name="Fabric" color="#c9baa6" roughness={0.9} />
      </RoundedBox>
    </group>
  )
}

function SofaMidcenturyLeather() {
  return (
    <group name="sofa-midcentury-leather">
      <RoundedBox args={[2.04, 0.07, 0.82]} radius={0.015} position={[0, 0.2, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#5c3e2b" roughness={0.44} metalness={0.04} />
      </RoundedBox>
      {[-1.02, 1.02].map((x, idx) => (
        <group key={idx} position={[x, 0, 0]}>
          <RoundedBox args={[0.06, 0.42, 0.82]} radius={0.015} position={[0, 0.41, 0]} castShadow receiveShadow>
            <meshStandardMaterial name="Wood" color="#5c3e2b" roughness={0.44} metalness={0.04} />
          </RoundedBox>
          <mesh position={[0, 0.1, 0.33]} rotation={[0.08, 0, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.014, 0.21, 14]} />
            <meshStandardMaterial name="Wood" color="#4f3423" roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.1, -0.33]} rotation={[-0.08, 0, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.014, 0.21, 14]} />
            <meshStandardMaterial name="Wood" color="#4f3423" roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.022, 0.338]}>
            <cylinderGeometry args={[0.017, 0.014, 0.045, 12]} />
            <meshStandardMaterial name="Metal" color="#c4a25e" roughness={0.28} metalness={0.85} />
          </mesh>
          <mesh position={[0, 0.022, -0.338]}>
            <cylinderGeometry args={[0.017, 0.014, 0.045, 12]} />
            <meshStandardMaterial name="Metal" color="#c4a25e" roughness={0.28} metalness={0.85} />
          </mesh>
        </group>
      ))}
      {[-0.48, 0.48].map((x, idx) => (
        <group key={idx}>
          <RoundedBox
            args={[0.94, 0.19, 0.78]}
            radius={0.055}
            smoothness={4}
            position={[x, 0.33, 0.03]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial name="Fabric" color="#9d5b3b" roughness={0.46} metalness={0.05} />
          </RoundedBox>
          <RoundedBox
            args={[0.93, 0.4, 0.17]}
            radius={0.06}
            smoothness={4}
            position={[x, 0.6, -0.26]}
            rotation={[-0.16, 0, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial name="Fabric" color="#965637" roughness={0.48} metalness={0.05} />
          </RoundedBox>
        </group>
      ))}
      {[-0.92, 0.92].map((x, idx) => (
        <mesh key={idx} position={[x, 0.5, 0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.075, 0.68, 18]} />
          <meshStandardMaterial name="Fabric" color="#8c4e31" roughness={0.45} metalness={0.05} />
        </mesh>
      ))}
    </group>
  )
}

function TableOakOval() {
  return (
    <group name="table-oak-oval">
      <mesh position={[0, 0.38, 0]} scale={[1.26, 1, 0.68]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.48, 0.045, 48]} />
        <meshStandardMaterial name="Wood" color="#c69f73" roughness={0.5} metalness={0.02} />
      </mesh>
      <mesh position={[0, 0.34, 0]} scale={[1.05, 1, 0.52]} castShadow>
        <cylinderGeometry args={[0.45, 0.45, 0.035, 36]} />
        <meshStandardMaterial name="Wood" color="#aa8258" roughness={0.56} />
      </mesh>
      {[
        [-0.36, 0.18, 0.18, 0.12, -0.1],
        [0.36, 0.18, 0.18, -0.12, -0.1],
        [-0.36, 0.18, -0.18, 0.12, 0.1],
        [0.36, 0.18, -0.18, -0.12, 0.1],
      ].map(([x, y, z, rz, rx], idx) => (
        <mesh key={idx} position={[x, y, z]} rotation={[rx, 0, rz]} castShadow>
          <cylinderGeometry args={[0.015, 0.012, 0.37, 14]} />
          <meshStandardMaterial name="Metal" color="#2d2b2a" roughness={0.42} metalness={0.68} />
        </mesh>
      ))}
      <mesh position={[0, 0.12, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.01, 0.01, 0.72, 12]} />
        <meshStandardMaterial name="Metal" color="#2d2b2a" roughness={0.42} metalness={0.68} />
      </mesh>
    </group>
  )
}

function TableWalnutSlab() {
  return (
    <group name="table-walnut-slab">
      <RoundedBox args={[1.14, 0.06, 0.74]} radius={0.018} position={[0, 0.34, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#6c4b35" roughness={0.44} metalness={0.04} />
      </RoundedBox>
      <RoundedBox args={[0.92, 0.032, 0.62]} radius={0.01} position={[0, 0.12, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Body" color="#4e3627" roughness={0.55} />
      </RoundedBox>
      {[-0.45, 0.45].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[0.055, 0.33, 0.64]}
          radius={0.012}
          position={[x, 0.165, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial name="Wood" color="#5d3f2c" roughness={0.48} />
        </RoundedBox>
      ))}
    </group>
  )
}

/**
 * 刻意不包含 Fabric / Wood / Body 材质（仅 Glass 与 Chrome）
 * 用于演示上传贴图到无约定材质家具时自动立起 1.2m 双面参考图片板
 */
function TableGlassChrome() {
  return (
    <group name="table-glass-chrome">
      <RoundedBox args={[1.18, 0.022, 0.66]} radius={0.008} position={[0, 0.39, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial
          name="Glass"
          color="#d9e5e6"
          transparent
          opacity={0.46}
          roughness={0.08}
          metalness={0.12}
          reflectivity={0.9}
        />
      </RoundedBox>
      <RoundedBox args={[0.96, 0.016, 0.5]} radius={0.006} position={[0, 0.14, 0]} receiveShadow>
        <meshPhysicalMaterial
          name="Glass"
          color="#c9d6d8"
          transparent
          opacity={0.55}
          roughness={0.32}
          metalness={0.08}
        />
      </RoundedBox>
      {[-0.5, 0.5].map((x, idx) => (
        <group key={idx} position={[x, 0, 0]}>
          <mesh position={[0, 0.015, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.62, 16]} />
            <meshStandardMaterial name="Chrome" color="#dfe3e6" roughness={0.12} metalness={0.94} />
          </mesh>
          <mesh position={[0, 0.372, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.013, 0.013, 0.62, 16]} />
            <meshStandardMaterial name="Chrome" color="#dfe3e6" roughness={0.12} metalness={0.94} />
          </mesh>
          <mesh position={[0, 0.195, 0.295]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.37, 16]} />
            <meshStandardMaterial name="Chrome" color="#dfe3e6" roughness={0.12} metalness={0.94} />
          </mesh>
          <mesh position={[0, 0.195, -0.295]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.37, 16]} />
            <meshStandardMaterial name="Chrome" color="#dfe3e6" roughness={0.12} metalness={0.94} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.135, 0.24]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.01, 0.01, 1.0, 14]} />
        <meshStandardMaterial name="Chrome" color="#dfe3e6" roughness={0.12} metalness={0.94} />
      </mesh>
      <mesh position={[0, 0.135, -0.24]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.01, 0.01, 1.0, 14]} />
        <meshStandardMaterial name="Chrome" color="#dfe3e6" roughness={0.12} metalness={0.94} />
      </mesh>
    </group>
  )
}

function TableDiningOak() {
  const chairs: Array<[number, number, number]> = [
    [-0.36, -0.52, 0],
    [0.36, -0.52, 0],
    [-0.36, 0.52, Math.PI],
    [0.36, 0.52, Math.PI],
  ]

  return (
    <group name="table-dining-oak">
      {/* 1.40m × 0.84m 白橡木实木餐桌 */}
      <RoundedBox args={[1.4, 0.045, 0.84]} radius={0.016} position={[0, 0.74, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#c29b70" roughness={0.5} />
      </RoundedBox>
      {[
        [-0.58, 0.36, -0.32],
        [0.58, 0.36, -0.32],
        [-0.58, 0.36, 0.32],
        [0.58, 0.36, 0.32],
      ].map(([x, y, z], idx) => (
        <mesh key={idx} position={[x, y, z]} castShadow>
          <cylinderGeometry args={[0.024, 0.017, 0.72, 14]} />
          <meshStandardMaterial name="Wood" color="#a98157" roughness={0.54} />
        </mesh>
      ))}

      {/* 四把配套餐椅 */}
      {chairs.map(([cx, cz, ry], idx) => (
        <group key={idx} position={[cx, 0, cz]} rotation={[0, ry, 0]}>
          <RoundedBox args={[0.42, 0.055, 0.4]} radius={0.02} position={[0, 0.45, 0]} castShadow>
            <meshStandardMaterial name="Fabric" color="#dad2c4" roughness={0.85} />
          </RoundedBox>
          <RoundedBox args={[0.4, 0.24, 0.045]} radius={0.015} position={[0, 0.72, -0.17]} castShadow>
            <meshStandardMaterial name="Wood" color="#b68d62" roughness={0.54} />
          </RoundedBox>
          {[
            [-0.17, 0.22, 0.16],
            [0.17, 0.22, 0.16],
            [-0.17, 0.4, -0.16],
            [0.17, 0.4, -0.16],
          ].map(([lx, ly, lz], j) => (
            <mesh key={j} position={[lx, ly, lz]} castShadow>
              <cylinderGeometry args={[0.014, 0.011, ly * 2, 10]} />
              <meshStandardMaterial name="Wood" color="#a57e55" roughness={0.56} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function ChairLoungeCognac() {
  return (
    <group name="chair-lounge-cognac">
      {[-0.34, 0.34].map((x, idx) => (
        <group key={idx} position={[x, 0, 0]}>
          <mesh position={[0, 0.27, 0.24]} rotation={[-0.14, 0, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.016, 0.56, 14]} />
            <meshStandardMaterial name="Wood" color="#7f573b" roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.26, -0.24]} rotation={[0.2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.016, 0.55, 14]} />
            <meshStandardMaterial name="Wood" color="#7f573b" roughness={0.48} />
          </mesh>
          <RoundedBox args={[0.055, 0.038, 0.62]} radius={0.014} position={[0, 0.55, -0.01]} castShadow>
            <meshStandardMaterial name="Wood" color="#8a6042" roughness={0.46} />
          </RoundedBox>
        </group>
      ))}
      <mesh position={[0, 0.27, 0.18]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.016, 0.016, 0.68, 12]} />
        <meshStandardMaterial name="Wood" color="#734e34" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.22, -0.18]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.016, 0.016, 0.68, 12]} />
        <meshStandardMaterial name="Wood" color="#734e34" roughness={0.5} />
      </mesh>
      <RoundedBox
        args={[0.62, 0.13, 0.6]}
        radius={0.045}
        smoothness={4}
        position={[0, 0.35, 0.03]}
        rotation={[-0.12, 0, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial name="Fabric" color="#ab6548" roughness={0.72} />
      </RoundedBox>
      <RoundedBox
        args={[0.6, 0.42, 0.13]}
        radius={0.045}
        smoothness={4}
        position={[0, 0.59, -0.22]}
        rotation={[-0.28, 0, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial name="Fabric" color="#a25f43" roughness={0.72} />
      </RoundedBox>
    </group>
  )
}

function ChairSculptedBarrel() {
  return (
    <group name="chair-sculpted-barrel">
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.32, 0.33, 0.09, 32]} />
        <meshStandardMaterial name="Body" color="#3f4641" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.24, 0.02]} castShadow receiveShadow>
        <cylinderGeometry args={[0.35, 0.34, 0.31, 36]} />
        <meshStandardMaterial name="Fabric" color="#708275" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.51, 0]} rotation={[0, Math.PI * 0.85, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.37, 0.36, 0.46, 36, 1, true, 0, Math.PI * 1.3]} />
        <meshStandardMaterial name="Fabric" color="#687a6d" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.74, 0]} rotation={[Math.PI / 2, 0, -Math.PI * 0.15]} castShadow>
        <torusGeometry args={[0.365, 0.045, 14, 36, Math.PI * 1.3]} />
        <meshStandardMaterial name="Fabric" color="#728578" roughness={0.9} />
      </mesh>
    </group>
  )
}

function LampArchBrass() {
  const archGeometry = useMemo(() => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(0, 1.98, 0.05),
      new THREE.Vector3(0, 1.66, 0.58)
    )
    return new THREE.TubeGeometry(curve, 36, 0.013, 12, false)
  }, [])

  useEffect(() => {
    return () => {
      archGeometry.dispose()
    }
  }, [archGeometry])

  return (
    <group name="lamp-arch-brass">
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.19, 0.2, 0.09, 32]} />
        <meshStandardMaterial name="Body" color="#d9d1c3" roughness={0.78} />
      </mesh>
      <mesh geometry={archGeometry} castShadow>
        <meshStandardMaterial name="Metal" color="#c8a55c" roughness={0.28} metalness={0.86} />
      </mesh>
      <mesh position={[0, 1.54, 0.58]} castShadow>
        <cylinderGeometry args={[0.14, 0.19, 0.23, 28, 1, true]} />
        <meshStandardMaterial
          name="Fabric"
          color="#f4ede0"
          emissive="#ffdfa8"
          emissiveIntensity={0.25}
          roughness={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 1.55, 0.58]}>
        <sphereGeometry args={[0.04, 16, 16]} />
        <meshBasicMaterial color="#fff3d6" />
      </mesh>
    </group>
  )
}

function LampCylinderPaper() {
  return (
    <group name="lamp-cylinder-paper">
      <RoundedBox args={[0.34, 0.045, 0.34]} radius={0.01} position={[0, 0.022, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#684935" roughness={0.5} />
      </RoundedBox>
      <RoundedBox args={[0.3, 0.028, 0.3]} radius={0.008} position={[0, 1.54, 0]} castShadow>
        <meshStandardMaterial name="Wood" color="#684935" roughness={0.5} />
      </RoundedBox>
      {[
        [-0.135, 0.78, -0.135],
        [0.135, 0.78, -0.135],
        [-0.135, 0.78, 0.135],
        [0.135, 0.78, 0.135],
      ].map(([x, y, z], idx) => (
        <mesh key={idx} position={[x, y, z]} castShadow>
          <cylinderGeometry args={[0.011, 0.011, 1.52, 10]} />
          <meshStandardMaterial name="Wood" color="#704f39" roughness={0.52} />
        </mesh>
      ))}
      <mesh position={[0, 0.78, 0]} castShadow>
        <cylinderGeometry args={[0.125, 0.125, 1.44, 28]} />
        <meshStandardMaterial
          name="Fabric"
          color="#f3eadb"
          emissive="#ffe2b5"
          emissiveIntensity={0.32}
          roughness={0.92}
        />
      </mesh>
    </group>
  )
}

function CabinetOakMedia() {
  return (
    <group name="cabinet-oak-media">
      {/* 电视柜主体 */}
      <RoundedBox args={[2.08, 0.34, 0.42]} radius={0.018} position={[0, 0.31, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#c0966a" roughness={0.52} />
      </RoundedBox>
      {/* 居中深色抽屉面板 */}
      <RoundedBox args={[0.68, 0.24, 0.02]} radius={0.008} position={[0, 0.31, 0.21]} castShadow>
        <meshStandardMaterial name="Body" color="#47423c" roughness={0.62} />
      </RoundedBox>
      {/* 哑光黑金属细腿 */}
      {[
        [-0.88, 0.075, 0.15],
        [0.88, 0.075, 0.15],
        [-0.88, 0.075, -0.15],
        [0.88, 0.075, -0.15],
      ].map(([x, y, z], idx) => (
        <mesh key={idx} position={[x, y, z]} castShadow>
          <cylinderGeometry args={[0.014, 0.012, 0.15, 12]} />
          <meshStandardMaterial name="Metal" color="#2e2c2a" roughness={0.42} metalness={0.72} />
        </mesh>
      ))}
      {/* 超薄哑光电视屏（置中台面立架） */}
      <RoundedBox args={[1.42, 0.8, 0.035]} radius={0.01} position={[0, 1.02, -0.04]} castShadow>
        <meshStandardMaterial name="Metal" color="#1e1f22" roughness={0.28} metalness={0.35} />
      </RoundedBox>
      <mesh position={[0, 0.56, -0.04]}>
        <boxGeometry args={[0.26, 0.16, 0.05]} />
        <meshStandardMaterial name="Metal" color="#2b2a29" roughness={0.4} metalness={0.65} />
      </mesh>
    </group>
  )
}

function CabinetWalnutCredenza() {
  return (
    <group name="cabinet-walnut-credenza">
      <RoundedBox args={[2.02, 0.38, 0.44]} radius={0.018} position={[0, 0.34, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#684834" roughness={0.46} />
      </RoundedBox>
      {[-0.64, 0, 0.64].map((x, idx) => (
        <group key={idx} position={[x, 0.34, 0.222]}>
          <RoundedBox args={[0.6, 0.3, 0.016]} radius={0.006}>
            <meshStandardMaterial name="Body" color="#573b29" roughness={0.5} />
          </RoundedBox>
          <mesh position={[0, 0.05, 0.018]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.008, 0.008, 0.12, 10]} />
            <meshStandardMaterial name="Metal" color="#c7a55e" roughness={0.26} metalness={0.88} />
          </mesh>
        </group>
      ))}
      {[
        [-0.86, 0.08, 0.16],
        [0.86, 0.08, 0.16],
        [-0.86, 0.08, -0.16],
        [0.86, 0.08, -0.16],
      ].map(([x, y, z], idx) => (
        <mesh key={idx} position={[x, y, z]} castShadow>
          <cylinderGeometry args={[0.018, 0.012, 0.16, 12]} />
          <meshStandardMaterial name="Wood" color="#523726" roughness={0.5} />
        </mesh>
      ))}
      {/* 超薄电视屏 */}
      <RoundedBox args={[1.44, 0.82, 0.035]} radius={0.01} position={[0, 1.05, -0.05]} castShadow>
        <meshStandardMaterial name="Metal" color="#1e1f22" roughness={0.28} metalness={0.35} />
      </RoundedBox>
    </group>
  )
}

function BedNordicOak({ compact = false }: { compact?: boolean }) {
  const w = compact ? 1.52 : 1.84
  const l = compact ? 1.98 : 2.06
  return (
    <group name="bed-nordic-oak">
      {/* 实木床框与四腿 */}
      <RoundedBox args={[w, 0.18, l]} radius={0.025} position={[0, 0.22, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#b89065" roughness={0.54} />
      </RoundedBox>
      {[
        [-w / 2 + 0.08, 0.07, -l / 2 + 0.08],
        [w / 2 - 0.08, 0.07, -l / 2 + 0.08],
        [-w / 2 + 0.08, 0.07, l / 2 - 0.08],
        [w / 2 - 0.08, 0.07, l / 2 - 0.08],
      ].map(([x, y, z], idx) => (
        <mesh key={idx} position={[x, y, z]} castShadow>
          <cylinderGeometry args={[0.026, 0.018, 0.15, 12]} />
          <meshStandardMaterial name="Wood" color="#9e784f" roughness={0.58} />
        </mesh>
      ))}
      {/* 实木靠背床头板 + 软包靠垫 */}
      <RoundedBox args={[w + 0.06, 0.72, 0.07]} radius={0.02} position={[0, 0.62, -l / 2 + 0.03]} castShadow receiveShadow>
        <meshStandardMaterial name="Wood" color="#b2895e" roughness={0.52} />
      </RoundedBox>
      <RoundedBox args={[w - 0.12, 0.44, 0.09]} radius={0.04} position={[0, 0.68, -l / 2 + 0.1]} castShadow>
        <meshStandardMaterial name="Fabric" color="#dad2c3" roughness={0.86} />
      </RoundedBox>
      {/* 床垫与被褥 */}
      <RoundedBox args={[w - 0.08, 0.2, l - 0.14]} radius={0.045} position={[0, 0.4, 0.02]} castShadow receiveShadow>
        <meshStandardMaterial name="Fabric" color="#f2eee7" roughness={0.9} />
      </RoundedBox>
      <RoundedBox args={[w - 0.04, 0.12, l * 0.62]} radius={0.05} position={[0, 0.47, l * 0.14]} castShadow receiveShadow>
        <meshStandardMaterial name="Fabric" color="#d8cfc0" roughness={0.88} />
      </RoundedBox>
      {/* 两只枕头 */}
      {[-w * 0.22, w * 0.22].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[w * 0.36, 0.11, 0.36]}
          radius={0.045}
          position={[x, 0.54, -l / 2 + 0.34]}
          rotation={[0.14, 0, 0]}
          castShadow
        >
          <meshStandardMaterial name="Fabric" color="#eee9e0" roughness={0.88} />
        </RoundedBox>
      ))}
    </group>
  )
}

function BedCloudFabric({ compact = false }: { compact?: boolean }) {
  const w = compact ? 1.52 : 1.84
  const l = compact ? 1.98 : 2.08
  return (
    <group name="bed-cloud-fabric">
      {/* 内收悬浮底架 */}
      <RoundedBox args={[w - 0.28, 0.12, l - 0.28]} radius={0.02} position={[0, 0.06, 0]} castShadow>
        <meshStandardMaterial name="Body" color="#47433e" roughness={0.78} />
      </RoundedBox>
      {/* 软包宽厚床围 */}
      <RoundedBox args={[w, 0.24, l]} radius={0.07} position={[0, 0.24, 0]} castShadow receiveShadow>
        <meshStandardMaterial name="Fabric" color="#e6e0d5" roughness={0.92} />
      </RoundedBox>
      {/* 圆润分块软包床头 */}
      {[-w * 0.24, w * 0.24].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[w * 0.48, 0.66, 0.18]}
          radius={0.075}
          position={[x, 0.62, -l / 2 + 0.08]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial name="Fabric" color="#e1dad0" roughness={0.92} />
        </RoundedBox>
      ))}
      {/* 雾蓝拼色被褥 */}
      <RoundedBox args={[w - 0.12, 0.18, l - 0.24]} radius={0.05} position={[0, 0.42, 0.06]} castShadow receiveShadow>
        <meshStandardMaterial name="Fabric" color="#f2efe9" roughness={0.88} />
      </RoundedBox>
      <RoundedBox args={[w - 0.08, 0.12, l * 0.58]} radius={0.055} position={[0, 0.48, l * 0.17]} castShadow receiveShadow>
        <meshStandardMaterial name="Fabric" color="#8c9ba1" roughness={0.86} />
      </RoundedBox>
      {[-w * 0.21, w * 0.21].map((x, idx) => (
        <RoundedBox
          key={idx}
          args={[w * 0.35, 0.11, 0.34]}
          radius={0.045}
          position={[x, 0.55, -l / 2 + 0.38]}
          rotation={[0.16, 0, 0]}
          castShadow
        >
          <meshStandardMaterial name="Fabric" color="#f4f1eb" roughness={0.88} />
        </RoundedBox>
      ))}
    </group>
  )
}

export function ProceduralFurniture({
  furnitureId,
  anchorId,
}: {
  furnitureId: string
  anchorId?: string
}) {
  const compactBed = anchorId === 'guestBed1' || anchorId === 'guestBed2'

  switch (furnitureId) {
    case 'sofa-nordic-linen':
      return <SofaNordicLinen />
    case 'sofa-modular-boucle':
      return <SofaModularBoucle />
    case 'sofa-midcentury-leather':
      return <SofaMidcenturyLeather />
    case 'table-oak-oval':
      return <TableOakOval />
    case 'table-walnut-slab':
      return <TableWalnutSlab />
    case 'table-glass-chrome':
      return <TableGlassChrome />
    case 'table-dining-oak':
      return <TableDiningOak />
    case 'chair-lounge-cognac':
      return <ChairLoungeCognac />
    case 'chair-sculpted-barrel':
      return <ChairSculptedBarrel />
    case 'lamp-arch-brass':
      return <LampArchBrass />
    case 'lamp-cylinder-paper':
      return <LampCylinderPaper />
    case 'cabinet-oak-media':
      return <CabinetOakMedia />
    case 'cabinet-walnut-credenza':
      return <CabinetWalnutCredenza />
    case 'bed-nordic-oak':
      return <BedNordicOak compact={compactBed} />
    case 'bed-cloud-fabric':
      return <BedCloudFabric compact={compactBed} />
    default:
      return <SofaNordicLinen />
  }
}
