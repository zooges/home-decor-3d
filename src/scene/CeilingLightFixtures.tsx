import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { toWorldX, toWorldZ } from '../catalog/floorPlan'
import { useDecorStore } from '../store/useDecorStore'
import type { BuiltInDecorId, CeilingLightStyle } from '../types/decor'
import { kelvinToHex } from '../utils/colorTemp'
import { popPointerCursor, pushPointerCursor } from './cursorManager'

const CEILING_Y = 2.9

function useFixtureMaterials(kelvin: number, isOn: boolean, brightness: number) {
  return useMemo(() => {
    const lightHex = kelvinToHex(kelvin)
    const emissivePower = isOn ? Math.max(0.45, 2.2 * brightness) : 0

    const brass = new THREE.MeshStandardMaterial({
      color: '#c9a25e',
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 0.88,
    })
    const matteBlack = new THREE.MeshStandardMaterial({
      color: '#201f1e',
      roughness: 0.42,
      metalness: 0.48,
      envMapIntensity: 0.55,
    })
    const diffuser = new THREE.MeshStandardMaterial({
      color: isOn ? '#fff9ef' : '#ded9cf',
      roughness: 0.4,
      metalness: 0.02,
      emissive: new THREE.Color(lightHex),
      emissiveIntensity: emissivePower,
      toneMapped: false,
    })
    const milkGlass = new THREE.MeshStandardMaterial({
      color: isOn ? '#fffaf2' : '#e6e2da',
      roughness: 0.26,
      metalness: 0.04,
      emissive: new THREE.Color(lightHex),
      emissiveIntensity: isOn ? Math.max(0.4, 1.9 * brightness) : 0,
      toneMapped: false,
    })
    return { brass, matteBlack, diffuser, milkGlass }
  }, [brightness, isOn, kelvin])
}

type FixtureMats = ReturnType<typeof useFixtureMaterials>

function LivingFixture({ style, mats }: { style: CeilingLightStyle; mats: FixtureMats }) {
  const livingX = toWorldX(2.05)
  const livingZ = toWorldZ(8.25)

  if (style === 'ring-halo') {
    return (
      <group position={[livingX, 0, livingZ]}>
        <mesh position={[0, CEILING_Y - 0.022, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.16, 0.16, 0.04, 32]} />
        </mesh>
        {[0, 2.09, 4.18].map((a) => (
          <mesh key={a} position={[Math.cos(a) * 0.42, 2.7, Math.sin(a) * 0.42]} material={mats.matteBlack}>
            <cylinderGeometry args={[0.003, 0.003, 0.36, 6]} />
          </mesh>
        ))}
        <group position={[0, 2.54, 0]} rotation={[0.05, 0, -0.04]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.brass}>
            <torusGeometry args={[0.56, 0.018, 16, 64]} />
          </mesh>
          <mesh position={[0, -0.014, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.diffuser}>
            <torusGeometry args={[0.555, 0.011, 12, 64]} />
          </mesh>
        </group>
        <group position={[0.14, 2.4, -0.1]} rotation={[-0.08, 0, 0.06]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.brass}>
            <torusGeometry args={[0.36, 0.016, 16, 56]} />
          </mesh>
          <mesh position={[0, -0.012, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.diffuser}>
            <torusGeometry args={[0.355, 0.01, 12, 56]} />
          </mesh>
        </group>
      </group>
    )
  }

  if (style === 'molecular-globe') {
    const livingArms: Array<[number, number, number, number]> = [
      [0.52, -0.04, 0.24, 0.095],
      [-0.5, 0.03, -0.26, 0.095],
      [0.24, 0.06, -0.46, 0.085],
      [-0.26, -0.06, 0.44, 0.088],
      [0.14, -0.1, 0.12, 0.08],
      [-0.18, 0.09, -0.1, 0.08],
    ]
    return (
      <group position={[livingX, 0, livingZ]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.09, 0.09, 0.04, 24]} />
        </mesh>
        <mesh position={[0, 2.66, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.012, 0.012, 0.44, 12]} />
        </mesh>
        <mesh position={[0, 2.44, 0]} material={mats.brass}>
          <sphereGeometry args={[0.038, 16, 16]} />
        </mesh>
        {livingArms.map(([ax, ay, az, r], idx) => {
          const len = Math.hypot(ax, ay, az)
          const dir = new THREE.Vector3(ax, ay, az).normalize()
          const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
          return (
            <group key={idx} position={[0, 2.44, 0]}>
              <mesh position={[ax * 0.5, ay * 0.5, az * 0.5]} quaternion={quat} material={mats.brass}>
                <cylinderGeometry args={[0.008, 0.008, len, 10]} />
              </mesh>
              <mesh position={[ax, ay, az]} material={mats.milkGlass}>
                <sphereGeometry args={[r, 24, 24]} />
              </mesh>
            </group>
          )
        })}
      </group>
    )
  }

  if (style === 'track-minimal') {
    return (
      <group position={[livingX, CEILING_Y - 0.02, livingZ]}>
        {[-0.84, 0.84].map((ox) => (
          <group key={ox} position={[ox, 0, 0]}>
            <mesh material={mats.matteBlack}>
              <boxGeometry args={[0.045, 0.03, 2.4]} />
            </mesh>
            <mesh position={[0, -0.017, 0]} material={mats.diffuser}>
              <boxGeometry args={[0.024, 0.008, 1.3]} />
            </mesh>
            {[-0.86, 0.86].map((oz) => (
              <mesh key={oz} position={[0, -0.04, oz]} material={mats.matteBlack}>
                <cylinderGeometry args={[0.026, 0.026, 0.06, 14]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    )
  }

  return (
    <group position={[livingX, CEILING_Y - 0.03, livingZ]}>
      {[-0.72, 0.72].map((ox) => (
        <group key={ox} position={[ox, 0, 0]}>
          <mesh material={mats.brass}>
            <boxGeometry args={[0.044, 0.036, 1.95]} />
          </mesh>
          <mesh position={[0, -0.02, 0]} material={mats.diffuser}>
            <boxGeometry args={[0.028, 0.01, 1.88]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function DiningFixture({ style, mats }: { style: CeilingLightStyle; mats: FixtureMats }) {
  const diningX = toWorldX(4.94)
  const diningZ = toWorldZ(8.25)

  if (style === 'ring-halo') {
    return (
      <group position={[diningX, 0, diningZ]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.12, 0.12, 0.036, 28]} />
        </mesh>
        {[0, 2.09, 4.18].map((a) => (
          <mesh key={a} position={[Math.cos(a) * 0.38, 2.49, Math.sin(a) * 0.38]} material={mats.matteBlack}>
            <cylinderGeometry args={[0.003, 0.003, 0.78, 6]} />
          </mesh>
        ))}
        <mesh position={[0, 2.1, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.brass}>
          <torusGeometry args={[0.42, 0.016, 16, 56]} />
        </mesh>
        <mesh position={[0, 2.086, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.diffuser}>
          <torusGeometry args={[0.416, 0.01, 12, 56]} />
        </mesh>
      </group>
    )
  }

  if (style === 'molecular-globe') {
    return (
      <group position={[diningX, 0, diningZ]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.08, 0.08, 0.036, 20]} />
        </mesh>
        <mesh position={[0, 2.5, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.01, 0.01, 0.76, 10]} />
        </mesh>
        <mesh position={[0, 2.12, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.brass}>
          <cylinderGeometry args={[0.011, 0.011, 1.18, 12]} />
        </mesh>
        {[-0.48, -0.16, 0.16, 0.48].map((gx, i) => (
          <mesh key={gx} position={[gx, 2.12 + (i % 2 === 0 ? -0.075 : 0.075), 0]} material={mats.milkGlass}>
            <sphereGeometry args={[0.082, 22, 22]} />
          </mesh>
        ))}
      </group>
    )
  }

  if (style === 'track-minimal') {
    return (
      <group position={[diningX, CEILING_Y - 0.02, diningZ]} rotation={[0, Math.PI / 2, 0]}>
        <mesh material={mats.matteBlack}>
          <boxGeometry args={[1.28, 0.03, 0.044]} />
        </mesh>
        <mesh position={[0, -0.017, 0]} material={mats.diffuser}>
          <boxGeometry args={[1.18, 0.008, 0.024]} />
        </mesh>
      </group>
    )
  }

  return (
    <group position={[diningX, 0, diningZ]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, CEILING_Y - 0.02, 0]} material={mats.matteBlack}>
        <boxGeometry args={[0.92, 0.036, 0.07]} />
      </mesh>
      {[-0.42, 0.42].map((dx) => (
        <mesh key={dx} position={[dx, 2.48, 0]} material={mats.matteBlack}>
          <cylinderGeometry args={[0.004, 0.004, 0.8, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 2.08, 0]} material={mats.brass}>
        <boxGeometry args={[1.22, 0.032, 0.038]} />
      </mesh>
      <mesh position={[0, 2.062, 0]} material={mats.diffuser}>
        <boxGeometry args={[1.16, 0.012, 0.024]} />
      </mesh>
    </group>
  )
}

function MasterFixture({ style, mats }: { style: CeilingLightStyle; mats: FixtureMats }) {
  const masterX = toWorldX(8.68)
  const masterZ = toWorldZ(9.65)

  if (style === 'ring-halo') {
    return (
      <group position={[masterX, 0, masterZ]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.12, 0.12, 0.034, 24]} />
        </mesh>
        <mesh position={[0, 2.66, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.brass}>
          <torusGeometry args={[0.4, 0.016, 16, 56]} />
        </mesh>
        <mesh position={[0, 2.646, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.diffuser}>
          <torusGeometry args={[0.396, 0.01, 12, 56]} />
        </mesh>
      </group>
    )
  }

  if (style === 'molecular-globe') {
    return (
      <group position={[masterX, 0, masterZ]}>
        <mesh position={[0, CEILING_Y - 0.02, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.08, 0.08, 0.036, 20]} />
        </mesh>
        <mesh position={[0, 2.72, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.01, 0.01, 0.32, 10]} />
        </mesh>
        {[0, 2.09, 4.18].map((a) => (
          <group key={a} position={[0, 2.56, 0]}>
            <mesh position={[Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16]} rotation={[0, -a, Math.PI / 2]} material={mats.brass}>
              <cylinderGeometry args={[0.008, 0.008, 0.32, 8]} />
            </mesh>
            <mesh position={[Math.cos(a) * 0.3, -0.02, Math.sin(a) * 0.3]} material={mats.milkGlass}>
              <sphereGeometry args={[0.082, 22, 22]} />
            </mesh>
          </group>
        ))}
      </group>
    )
  }

  if (style === 'track-minimal') {
    return (
      <group position={[masterX, CEILING_Y - 0.02, masterZ]}>
        <mesh material={mats.matteBlack}>
          <boxGeometry args={[0.044, 0.03, 1.48]} />
        </mesh>
        <mesh position={[0, -0.017, 0]} material={mats.diffuser}>
          <boxGeometry args={[0.024, 0.008, 1.1]} />
        </mesh>
      </group>
    )
  }

  return (
    <group position={[masterX, CEILING_Y - 0.032, masterZ]}>
      <mesh material={mats.brass}>
        <boxGeometry args={[0.045, 0.036, 1.24]} />
      </mesh>
      <mesh position={[0, -0.02, 0]} material={mats.diffuser}>
        <boxGeometry args={[0.03, 0.01, 1.18]} />
      </mesh>
    </group>
  )
}

/**
 * 客厅、餐区、主卧三组独立可点击/独立换款/独立删除的 3D 建筑灯具
 */
export function CeilingLightFixtures() {
  const customLighting = useDecorStore((s) => s.customLighting)
  const wallMode = useDecorStore((s) => s.wallMode)
  const viewMode = useDecorStore((s) => s.viewMode)
  const hiddenDecor = useDecorStore((s) => s.hiddenDecor)
  const decorFinishOverrides = useDecorStore((s) => s.decorFinishOverrides)
  const selectDecor = useDecorStore((s) => s.selectDecor)

  const mats = useFixtureMaterials(
    customLighting.kelvin,
    customLighting.mainLightsOn,
    customLighting.interiorBrightness
  )

  if (viewMode !== 'vr' && wallMode === 'cutaway') return null

  const makeHandlers = (decorId: BuiltInDecorId, roomId: string) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (e.delta > 5) return
      e.stopPropagation()
      selectDecor(decorId, roomId)
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      pushPointerCursor()
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      popPointerCursor()
    },
  })

  const livingStyle = (decorFinishOverrides.chandelierLiving as CeilingLightStyle | undefined) ?? customLighting.ceilingStyle
  const diningStyle = (decorFinishOverrides.chandelierDining as CeilingLightStyle | undefined) ?? customLighting.ceilingStyle
  const masterStyle = (decorFinishOverrides.chandelierMaster as CeilingLightStyle | undefined) ?? customLighting.ceilingStyle

  return (
    <group name="CeilingFixturesRoot">
      {!hiddenDecor.chandelierLiving && (
        <group name="ChandelierLiving" {...makeHandlers('chandelierLiving', 'living')}>
          <LivingFixture style={livingStyle} mats={mats} />
        </group>
      )}
      {!hiddenDecor.chandelierDining && (
        <group name="ChandelierDining" {...makeHandlers('chandelierDining', 'living')}>
          <DiningFixture style={diningStyle} mats={mats} />
        </group>
      )}
      {!hiddenDecor.chandelierMaster && (
        <group name="ChandelierMaster" {...makeHandlers('chandelierMaster', 'master')}>
          <MasterFixture style={masterStyle} mats={mats} />
        </group>
      )}
    </group>
  )
}
