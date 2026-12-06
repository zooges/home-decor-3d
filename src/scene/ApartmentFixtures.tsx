import { RoundedBox } from '@react-three/drei'
import { toWorldX, toWorldZ } from '../catalog/floorPlan'

/**
 * 厨卫固装与入户标识（非替换建筑基础件，增强全屋户型辨识度）
 */
export function ApartmentFixtures() {
  return (
    <group name="ApartmentBuiltInFixtures">
      {/* ===== 厨房 5.6㎡：L 型现代橱柜（北墙 + 西墙） ===== */}
      <group name="KitchenCabinet">
        {/* 北侧台面橱柜 (x: 0.1..2.84, z: 0.1..0.68) */}
        <RoundedBox
          args={[2.72, 0.84, 0.58]}
          radius={0.015}
          position={[toWorldX(1.48), 0.42, toWorldZ(0.39)]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#efece6" roughness={0.58} metalness={0.03} />
        </RoundedBox>
        {/* 北侧岩板台面 */}
        <mesh position={[toWorldX(1.48), 0.855, toWorldZ(0.39)]} receiveShadow>
          <boxGeometry args={[2.74, 0.03, 0.6]} />
          <meshStandardMaterial color="#ded9d0" roughness={0.35} metalness={0.05} />
        </mesh>
        {/* 嵌入水槽 */}
        <mesh position={[toWorldX(1.48), 0.872, toWorldZ(0.39)]}>
          <boxGeometry args={[0.64, 0.008, 0.4]} />
          <meshStandardMaterial color="#8c9196" roughness={0.28} metalness={0.78} />
        </mesh>

        {/* 西侧灶台延伸段 (x: 0.1..0.68, z: 0.68..1.72) */}
        <RoundedBox
          args={[0.58, 0.84, 1.04]}
          radius={0.015}
          position={[toWorldX(0.39), 0.42, toWorldZ(1.2)]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#efece6" roughness={0.58} metalness={0.03} />
        </RoundedBox>
        <mesh position={[toWorldX(0.39), 0.855, toWorldZ(1.2)]} receiveShadow>
          <boxGeometry args={[0.6, 0.03, 1.06]} />
          <meshStandardMaterial color="#ded9d0" roughness={0.35} metalness={0.05} />
        </mesh>
        {/* 电磁灶面 */}
        <mesh position={[toWorldX(0.39), 0.872, toWorldZ(1.22)]}>
          <boxGeometry args={[0.42, 0.008, 0.62]} />
          <meshStandardMaterial color="#2a2928" roughness={0.18} metalness={0.3} />
        </mesh>

        {/* 东侧嵌入冰箱位 */}
        <RoundedBox
          args={[0.62, 1.82, 0.64]}
          radius={0.02}
          position={[toWorldX(2.54), 0.91, toWorldZ(1.38)]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#e5e2dc" roughness={0.36} metalness={0.16} />
        </RoundedBox>
      </group>

      {/* ===== 客卫 3.0㎡ (x: 5.83..7.38, z: 2.37..4.32) ===== */}
      <group name="GuestBathroomFixtures">
        {/* 洗手台（东墙靠北） */}
        <RoundedBox
          args={[0.48, 0.8, 0.78]}
          radius={0.015}
          position={[toWorldX(7.04), 0.4, toWorldZ(3.15)]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#f2f0ec" roughness={0.45} />
        </RoundedBox>
        <mesh position={[toWorldX(7.04), 0.815, toWorldZ(3.15)]}>
          <cylinderGeometry args={[0.18, 0.16, 0.06, 24]} />
          <meshStandardMaterial color="#ffffff" roughness={0.2} />
        </mesh>
        {/* 马桶（西墙） */}
        <group position={[toWorldX(6.16), 0, toWorldZ(3.55)]}>
          <RoundedBox args={[0.2, 0.72, 0.38]} radius={0.03} position={[-0.14, 0.36, 0]} castShadow>
            <meshStandardMaterial color="#f8f8f6" roughness={0.22} />
          </RoundedBox>
          <mesh position={[0.1, 0.21, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.14, 0.42, 20]} />
            <meshStandardMaterial color="#f8f8f6" roughness={0.22} />
          </mesh>
        </group>
      </group>

      {/* ===== 主卫 5.2㎡ (x: 7.80..10.13, z: 5.38..7.61) ===== */}
      <group name="MasterBathroomFixtures">
        {/* 双人岩板洗手台（南墙） */}
        <RoundedBox
          args={[1.28, 0.8, 0.5]}
          radius={0.018}
          position={[toWorldX(8.98), 0.4, toWorldZ(7.24)]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#ebe7df" roughness={0.48} />
        </RoundedBox>
        <mesh position={[toWorldX(8.68), 0.818, toWorldZ(7.24)]}>
          <cylinderGeometry args={[0.18, 0.15, 0.05, 24]} />
          <meshStandardMaterial color="#ffffff" roughness={0.18} />
        </mesh>
        <mesh position={[toWorldX(9.28), 0.818, toWorldZ(7.24)]}>
          <cylinderGeometry args={[0.18, 0.15, 0.05, 24]} />
          <meshStandardMaterial color="#ffffff" roughness={0.18} />
        </mesh>
        {/* 马桶（西墙北段） */}
        <group position={[toWorldX(8.16), 0, toWorldZ(6.02)]}>
          <RoundedBox args={[0.2, 0.72, 0.38]} radius={0.03} position={[-0.14, 0.36, 0]} castShadow>
            <meshStandardMaterial color="#f8f8f6" roughness={0.22} />
          </RoundedBox>
          <mesh position={[0.1, 0.21, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.14, 0.42, 20]} />
            <meshStandardMaterial color="#f8f8f6" roughness={0.22} />
          </mesh>
        </group>
        {/* 淋浴房无框玻璃隔断（东北角） */}
        <mesh position={[toWorldX(9.02), 1.02, toWorldZ(5.96)]}>
          <boxGeometry args={[0.02, 2.04, 1.05]} />
          <meshPhysicalMaterial
            color="#d8e4e6"
            transparent
            opacity={0.34}
            roughness={0.08}
            metalness={0.1}
          />
        </mesh>
      </group>

      {/* ===== 玄关入户方向提示与薄鞋柜 ===== */}
      <group name="EntrywayFixture">
        <RoundedBox
          args={[0.34, 1.05, 1.05]}
          radius={0.018}
          position={[toWorldX(2.68), 0.525, toWorldZ(2.62)]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#e8e2d6" roughness={0.62} />
        </RoundedBox>
        {/* 入户门地垫 */}
        <mesh position={[toWorldX(0.48), 0.008, toWorldZ(2.46)]} receiveShadow>
          <boxGeometry args={[0.68, 0.012, 0.88]} />
          <meshStandardMaterial color="#7d7469" roughness={0.92} />
        </mesh>
      </group>
    </group>
  )
}
