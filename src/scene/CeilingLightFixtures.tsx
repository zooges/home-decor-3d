import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { toWorldX, toWorldZ } from '../catalog/floorPlan'
import { useDecorStore } from '../store/useDecorStore'
import { kelvinToHex } from '../utils/colorTemp'
import { popPointerCursor, pushPointerCursor } from './cursorManager'

const CEILING_Y = 2.9

function useFixtureMaterials(kelvin: number, isOn: boolean, brightness: number) {
  return useMemo(() => {
    const lightHex = kelvinToHex(kelvin)
    const emissivePower = isOn ? Math.max(0.45, 2.35 * brightness) : 0

    const brass = new THREE.MeshStandardMaterial({
      color: '#cfa963',
      roughness: 0.24,
      metalness: 0.88,
    })
    const matteBlack = new THREE.MeshStandardMaterial({
      color: '#201f1e',
      roughness: 0.36,
      metalness: 0.55,
    })
    const diffuser = new THREE.MeshStandardMaterial({
      color: isOn ? '#fff9ef' : '#ded9cf',
      roughness: 0.35,
      metalness: 0.02,
      emissive: new THREE.Color(lightHex),
      emissiveIntensity: emissivePower,
      toneMapped: false,
    })
    const milkGlass = new THREE.MeshStandardMaterial({
      color: isOn ? '#fffaf2' : '#e6e2da',
      roughness: 0.22,
      metalness: 0.04,
      emissive: new THREE.Color(lightHex),
      emissiveIntensity: isOn ? Math.max(0.4, 2.0 * brightness) : 0,
      toneMapped: false,
    })
    return { brass, matteBlack, diffuser, milkGlass }
  }, [brightness, isOn, kelvin])
}

/**
 * 线性黄铜极简吊灯（餐厅悬吊长条灯 + 客厅双平行建筑线灯 + 主卧线性顶灯）
 */
function LinearBrassFixtures({
  brass,
  matteBlack,
  diffuser,
}: {
  brass: THREE.MeshStandardMaterial
  matteBlack: THREE.MeshStandardMaterial
  diffuser: THREE.MeshStandardMaterial
}) {
  const diningX = toWorldX(5.12)
  const diningZ = toWorldZ(8.25)
  const livingX = toWorldX(2.05)
  const livingZ = toWorldZ(8.25)
  const masterX = toWorldX(8.68)
  const masterZ = toWorldZ(9.65)

  return (
    <group name="CeilingFixtures_LinearBrass">
      {/* 沙发后餐区悬吊线性黄铜吊灯（沿餐桌长轴纵向排列） */}
      <group position={[diningX, 0, diningZ]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={matteBlack}>
          <boxGeometry args={[0.92, 0.036, 0.07]} />
        </mesh>
        {[-0.42, 0.42].map((dx) => (
          <mesh key={dx} position={[dx, 2.48, 0]} material={matteBlack}>
            <cylinderGeometry args={[0.004, 0.004, 0.80, 8]} />
          </mesh>
        ))}
        <mesh position={[0, 2.08, 0]} material={brass}>
          <boxGeometry args={[1.22, 0.032, 0.038]} />
        </mesh>
        <mesh position={[0, 2.062, 0]} material={diffuser}>
          <boxGeometry args={[1.16, 0.012, 0.024]} />
        </mesh>
      </group>

      {/* 客厅双平行极简黄铜线性主灯 */}
      <group position={[livingX, CEILING_Y - 0.03, livingZ]}>
        {[-0.72, 0.72].map((ox) => (
          <group key={ox} position={[ox, 0, 0]}>
            <mesh material={brass}>
              <boxGeometry args={[0.044, 0.036, 1.95]} />
            </mesh>
            <mesh position={[0, -0.02, 0]} material={diffuser}>
              <boxGeometry args={[0.028, 0.01, 1.88]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 主卧极简线性黄铜顶灯 */}
      <group position={[masterX, CEILING_Y - 0.032, masterZ]}>
        <mesh material={brass}>
          <boxGeometry args={[0.045, 0.036, 1.24]} />
        </mesh>
        <mesh position={[0, -0.02, 0]} material={diffuser}>
          <boxGeometry args={[0.03, 0.01, 1.18]} />
        </mesh>
      </group>
    </group>
  )
}

/**
 * 悬浮光环主灯（客厅雕塑错层双环吊灯 + 餐厅纤细光环 + 主卧单环吸顶）
 */
function RingHaloFixtures({
  brass,
  matteBlack,
  diffuser,
}: {
  brass: THREE.MeshStandardMaterial
  matteBlack: THREE.MeshStandardMaterial
  diffuser: THREE.MeshStandardMaterial
}) {
  const diningX = toWorldX(5.12)
  const diningZ = toWorldZ(8.25)
  const livingX = toWorldX(2.05)
  const livingZ = toWorldZ(8.25)
  const masterX = toWorldX(8.68)
  const masterZ = toWorldZ(9.65)

  return (
    <group name="CeilingFixtures_RingHalo">
      {/* 客厅雕塑双层光环吊灯 */}
      <group position={[livingX, 0, livingZ]}>
        <mesh position={[0, CEILING_Y - 0.022, 0]} material={brass}>
          <cylinderGeometry args={[0.16, 0.16, 0.04, 32]} />
        </mesh>
        {[0, 2.09, 4.18].map((a) => (
          <mesh
            key={a}
            position={[Math.cos(a) * 0.42, 2.70, Math.sin(a) * 0.42]}
            material={matteBlack}
          >
            <cylinderGeometry args={[0.003, 0.003, 0.36, 6]} />
          </mesh>
        ))}
        {/* 上层大光环 */}
        <group position={[0, 2.54, 0]} rotation={[0.05, 0, -0.04]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={brass}>
            <torusGeometry args={[0.56, 0.018, 16, 64]} />
          </mesh>
          <mesh position={[0, -0.014, 0]} rotation={[Math.PI / 2, 0, 0]} material={diffuser}>
            <torusGeometry args={[0.555, 0.011, 12, 64]} />
          </mesh>
        </group>
        {/* 下层错位小光环 */}
        <group position={[0.14, 2.40, -0.10]} rotation={[-0.08, 0, 0.06]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={brass}>
            <torusGeometry args={[0.36, 0.016, 16, 56]} />
          </mesh>
          <mesh position={[0, -0.012, 0]} rotation={[Math.PI / 2, 0, 0]} material={diffuser}>
            <torusGeometry args={[0.355, 0.01, 12, 56]} />
          </mesh>
        </group>
      </group>

      {/* 餐厅悬浮圆环吊灯 */}
      <group position={[diningX, 0, diningZ]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={brass}>
          <cylinderGeometry args={[0.12, 0.12, 0.036, 28]} />
        </mesh>
        {[0, 2.09, 4.18].map((a) => (
          <mesh
            key={a}
            position={[Math.cos(a) * 0.38, 2.49, Math.sin(a) * 0.38]}
            material={matteBlack}
          >
            <cylinderGeometry args={[0.003, 0.003, 0.78, 6]} />
          </mesh>
        ))}
        <mesh position={[0, 2.10, 0]} rotation={[Math.PI / 2, 0, 0]} material={brass}>
          <torusGeometry args={[0.42, 0.016, 16, 56]} />
        </mesh>
        <mesh position={[0, 2.086, 0]} rotation={[Math.PI / 2, 0, 0]} material={diffuser}>
          <torusGeometry args={[0.416, 0.01, 12, 56]} />
        </mesh>
      </group>

      {/* 主卧单环暖光悬浮主灯 */}
      <group position={[masterX, 0, masterZ]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={brass}>
          <cylinderGeometry args={[0.12, 0.12, 0.034, 24]} />
        </mesh>
        <mesh position={[0, 2.66, 0]} rotation={[Math.PI / 2, 0, 0]} material={brass}>
          <torusGeometry args={[0.40, 0.016, 16, 56]} />
        </mesh>
        <mesh position={[0, 2.646, 0]} rotation={[Math.PI / 2, 0, 0]} material={diffuser}>
          <torusGeometry args={[0.396, 0.01, 12, 56]} />
        </mesh>
      </group>
    </group>
  )
}

/**
 * 中古黄铜分子球灯（拉丝黄铜枝干 + 乳白磨砂玻璃发光球）
 */
function MolecularGlobeFixtures({
  brass,
  milkGlass,
}: {
  brass: THREE.MeshStandardMaterial
  milkGlass: THREE.MeshStandardMaterial
}) {
  const diningX = toWorldX(5.12)
  const diningZ = toWorldZ(8.25)
  const livingX = toWorldX(2.05)
  const livingZ = toWorldZ(8.25)
  const masterX = toWorldX(8.68)
  const masterZ = toWorldZ(9.65)

  const livingArms: Array<[number, number, number, number]> = [
    [0.52, -0.04, 0.24, 0.095],
    [-0.50, 0.03, -0.26, 0.095],
    [0.24, 0.06, -0.46, 0.085],
    [-0.26, -0.06, 0.44, 0.088],
    [0.14, -0.10, 0.12, 0.08],
    [-0.18, 0.09, -0.10, 0.08],
  ]

  return (
    <group name="CeilingFixtures_MolecularGlobe">
      {/* 客厅六头黄铜分子吊灯 */}
      <group position={[livingX, 0, livingZ]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={brass}>
          <cylinderGeometry args={[0.09, 0.09, 0.04, 24]} />
        </mesh>
        <mesh position={[0, 2.66, 0]} material={brass}>
          <cylinderGeometry args={[0.012, 0.012, 0.44, 12]} />
        </mesh>
        <mesh position={[0, 2.44, 0]} material={brass}>
          <sphereGeometry args={[0.038, 16, 16]} />
        </mesh>
        {livingArms.map(([ax, ay, az, r], idx) => {
          const len = Math.hypot(ax, ay, az)
          const dir = new THREE.Vector3(ax, ay, az).normalize()
          const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
          return (
            <group key={idx} position={[0, 2.44, 0]}>
              <mesh position={[ax * 0.5, ay * 0.5, az * 0.5]} quaternion={quat} material={brass}>
                <cylinderGeometry args={[0.008, 0.008, len, 10]} />
              </mesh>
              <mesh position={[ax, ay, az]} material={milkGlass}>
                <sphereGeometry args={[r, 24, 24]} />
              </mesh>
            </group>
          )
        })}
      </group>

      {/* 沙发后餐区四头线性分子球吊灯 */}
      <group position={[diningX, 0, diningZ]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={brass}>
          <cylinderGeometry args={[0.08, 0.08, 0.036, 20]} />
        </mesh>
        <mesh position={[0, 2.50, 0]} material={brass}>
          <cylinderGeometry args={[0.01, 0.01, 0.76, 10]} />
        </mesh>
        <mesh position={[0, 2.12, 0]} rotation={[0, 0, Math.PI / 2]} material={brass}>
          <cylinderGeometry args={[0.011, 0.011, 1.18, 12]} />
        </mesh>
        {[-0.48, -0.16, 0.16, 0.48].map((gx, i) => (
          <mesh key={gx} position={[gx, 2.12 + (i % 2 === 0 ? -0.075 : 0.075), 0]} material={milkGlass}>
            <sphereGeometry args={[0.082, 22, 22]} />
          </mesh>
        ))}
      </group>

      {/* 主卧三头分子玻璃球顶灯 */}
      <group position={[masterX, 0, masterZ]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={brass}>
          <cylinderGeometry args={[0.08, 0.08, 0.036, 20]} />
        </mesh>
        <mesh position={[0, 2.72, 0]} material={brass}>
          <cylinderGeometry args={[0.01, 0.01, 0.32, 10]} />
        </mesh>
        {[0, 2.09, 4.18].map((a) => (
          <group key={a} position={[0, 2.56, 0]}>
            <mesh
              position={[Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16]}
              rotation={[0, -a, Math.PI / 2]}
              material={brass}
            >
              <cylinderGeometry args={[0.008, 0.008, 0.32, 8]} />
            </mesh>
            <mesh position={[Math.cos(a) * 0.30, -0.02, Math.sin(a) * 0.30]} material={milkGlass}>
              <sphereGeometry args={[0.082, 22, 22]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

/**
 * 极简无主灯磁吸轨道（哑光黑嵌入式磁吸回字形轨道 + 可调折叠格栅与射灯头）
 */
function TrackMinimalFixtures({
  matteBlack,
  diffuser,
}: {
  matteBlack: THREE.MeshStandardMaterial
  diffuser: THREE.MeshStandardMaterial
}) {
  const diningX = toWorldX(5.12)
  const diningZ = toWorldZ(8.25)
  const livingX = toWorldX(2.05)
  const livingZ = toWorldZ(8.25)
  const masterX = toWorldX(8.68)
  const masterZ = toWorldZ(9.65)

  return (
    <group name="CeilingFixtures_TrackMinimal">
      {/* 客厅回字形嵌入式哑光黑磁吸轨道 */}
      <group position={[livingX, CEILING_Y - 0.016, livingZ]}>
        {/* 东西双长轨 */}
        {[-0.95, 0.95].map((ox) => (
          <group key={ox} position={[ox, 0, 0]}>
            <mesh material={matteBlack}>
              <boxGeometry args={[0.042, 0.026, 2.75]} />
            </mesh>
            {[-0.78, 0.78].map((oz) => (
              <mesh key={oz} position={[0, -0.014, oz]} material={diffuser}>
                <boxGeometry args={[0.022, 0.008, 0.56]} />
              </mesh>
            ))}
            {/* 磁吸柱形洗墙射灯头 */}
            <mesh position={[0, -0.055, 0]} rotation={[0, 0, ox > 0 ? 0.25 : -0.25]} material={matteBlack}>
              <cylinderGeometry args={[0.024, 0.026, 0.085, 16]} />
            </mesh>
          </group>
        ))}
        {/* 南北连接短轨 */}
        {[-1.355, 1.355].map((oz) => (
          <mesh key={oz} position={[0, 0, oz]} material={matteBlack}>
            <boxGeometry args={[1.94, 0.026, 0.042]} />
          </mesh>
        ))}
      </group>

      {/* 沙发后餐区磁吸极简三头小吊灯轨道 */}
      <group position={[diningX, 0, diningZ]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, CEILING_Y - 0.018, 0]} material={matteBlack}>
          <boxGeometry args={[1.28, 0.028, 0.042]} />
        </mesh>
        {[-0.42, 0, 0.42].map((dx) => (
          <group key={dx} position={[dx, 0, 0]}>
            <mesh position={[0, 2.49, 0]} material={matteBlack}>
              <cylinderGeometry args={[0.003, 0.003, 0.78, 8]} />
            </mesh>
            <mesh position={[0, 2.10, 0]} material={matteBlack}>
              <cylinderGeometry args={[0.024, 0.026, 0.14, 16]} />
            </mesh>
            <mesh position={[0, 2.028, 0]} material={diffuser}>
              <cylinderGeometry args={[0.021, 0.021, 0.01, 16]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 主卧双条磁吸无主灯 */}
      <group position={[masterX, CEILING_Y - 0.016, masterZ]}>
        {[-0.56, 0.56].map((ox) => (
          <group key={ox} position={[ox, 0, 0]}>
            <mesh material={matteBlack}>
              <boxGeometry args={[0.04, 0.026, 1.68]} />
            </mesh>
            <mesh position={[0, -0.014, 0]} material={diffuser}>
              <boxGeometry args={[0.02, 0.008, 0.72]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

export function CeilingLightFixtures() {
  const wallMode = useDecorStore((s) => s.wallMode)
  const viewMode = useDecorStore((s) => s.viewMode)
  const customLighting = useDecorStore((s) => s.customLighting)
  const chandelierHidden = useDecorStore((s) => Boolean(s.hiddenDecor.chandelier))
  const selectDecor = useDecorStore((s) => s.selectDecor)

  const materials = useFixtureMaterials(
    customLighting.kelvin,
    customLighting.mainLightsOn,
    customLighting.interiorBrightness
  )

  if ((wallMode !== 'full' && viewMode !== 'vr') || chandelierHidden) {
    return null
  }

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return
    e.stopPropagation()
    selectDecor('chandelier')
  }

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    pushPointerCursor()
  }

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    popPointerCursor()
  }

  return (
    <group
      name="ClickableCeilingFixtures"
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      {customLighting.ceilingStyle === 'ring-halo' ? (
        <RingHaloFixtures
          brass={materials.brass}
          matteBlack={materials.matteBlack}
          diffuser={materials.diffuser}
        />
      ) : customLighting.ceilingStyle === 'molecular-globe' ? (
        <MolecularGlobeFixtures
          brass={materials.brass}
          milkGlass={materials.milkGlass}
        />
      ) : customLighting.ceilingStyle === 'track-minimal' ? (
        <TrackMinimalFixtures
          matteBlack={materials.matteBlack}
          diffuser={materials.diffuser}
        />
      ) : (
        <LinearBrassFixtures
          brass={materials.brass}
          matteBlack={materials.matteBlack}
          diffuser={materials.diffuser}
        />
      )}
    </group>
  )
}
