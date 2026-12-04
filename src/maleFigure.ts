import * as THREE from 'three'

const SKIN = 0xc68642
const SKIN_DARK = 0xa86b35
const HAIR = 0x2a1a12
const NIPPLE = 0xb56a4a

function mat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.05,
    ...opts,
  })
}

function add(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  const mesh = new THREE.Mesh(geo, material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, ry, rz)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

/** Stylized adult male figure assembled from primitives. */
export function createMaleFigure(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'MaleFigure'

  const skin = mat(SKIN)
  const skinDark = mat(SKIN_DARK)
  const hair = mat(HAIR, { roughness: 0.85 })
  const nipple = mat(NIPPLE, { roughness: 0.7 })

  // —— Head ——
  const head = new THREE.Group()
  head.position.set(0, 1.68, 0)
  root.add(head)

  add(head, new THREE.SphereGeometry(0.12, 32, 24), skin)
  add(head, new THREE.SphereGeometry(0.125, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.02, -0.01)
  // Jaw / neck base
  add(head, new THREE.CapsuleGeometry(0.055, 0.04, 6, 16), skin, 0, -0.13, 0.01)
  // Ears
  add(head, new THREE.SphereGeometry(0.025, 12, 10), skin, 0.115, 0, 0)
  add(head, new THREE.SphereGeometry(0.025, 12, 10), skin, -0.115, 0, 0)
  // Nose
  add(head, new THREE.ConeGeometry(0.018, 0.045, 8), skin, 0, -0.01, 0.11, Math.PI / 2, 0, 0)
  // Eyes
  add(head, new THREE.SphereGeometry(0.012, 10, 8), mat(0x1a1a1a), 0.035, 0.02, 0.105)
  add(head, new THREE.SphereGeometry(0.012, 10, 8), mat(0x1a1a1a), -0.035, 0.02, 0.105)

  // —— Neck ——
  add(root, new THREE.CylinderGeometry(0.05, 0.06, 0.1, 16), skin, 0, 1.5, 0)

  // —— Torso ——
  const torso = new THREE.Group()
  torso.position.set(0, 1.15, 0)
  root.add(torso)

  // Chest (wider)
  add(torso, new THREE.CapsuleGeometry(0.18, 0.22, 8, 20), skin, 0, 0.12, 0)
  // Abs / mid
  add(torso, new THREE.CapsuleGeometry(0.15, 0.18, 8, 20), skin, 0, -0.12, 0)
  // Pecs hint
  add(torso, new THREE.SphereGeometry(0.08, 16, 12), skin, 0.09, 0.2, 0.1)
  add(torso, new THREE.SphereGeometry(0.08, 16, 12), skin, -0.09, 0.2, 0.1)
  add(torso, new THREE.SphereGeometry(0.012, 8, 8), nipple, 0.09, 0.18, 0.17)
  add(torso, new THREE.SphereGeometry(0.012, 8, 8), nipple, -0.09, 0.18, 0.17)

  // —— Shoulders & Arms ——
  function arm(side: 1 | -1) {
    const g = new THREE.Group()
    g.position.set(side * 0.26, 1.32, 0)
    root.add(g)
    add(g, new THREE.SphereGeometry(0.07, 16, 12), skin) // shoulder
    add(g, new THREE.CapsuleGeometry(0.045, 0.28, 6, 12), skin, side * 0.02, -0.2, 0)
    add(g, new THREE.SphereGeometry(0.045, 12, 10), skin, side * 0.02, -0.38, 0) // elbow
    add(g, new THREE.CapsuleGeometry(0.038, 0.26, 6, 12), skin, side * 0.02, -0.54, 0.02)
    add(g, new THREE.SphereGeometry(0.04, 12, 10), skin, side * 0.02, -0.7, 0.02) // hand
  }
  arm(1)
  arm(-1)

  // —— Pelvis ——
  add(root, new THREE.SphereGeometry(0.16, 24, 18), skin, 0, 0.88, 0)
  add(root, new THREE.CapsuleGeometry(0.14, 0.08, 6, 16), skin, 0, 0.78, 0)

  // —— Legs ——
  function leg(side: 1 | -1) {
    const g = new THREE.Group()
    g.position.set(side * 0.1, 0.72, 0)
    root.add(g)
    add(g, new THREE.CapsuleGeometry(0.07, 0.32, 6, 14), skin, 0, -0.22, 0) // thigh
    add(g, new THREE.SphereGeometry(0.055, 12, 10), skin, 0, -0.42, 0.02) // knee
    add(g, new THREE.CapsuleGeometry(0.05, 0.3, 6, 14), skin, 0, -0.62, 0) // shin
    add(g, new THREE.BoxGeometry(0.08, 0.05, 0.18), skin, 0, -0.82, 0.04) // foot
  }
  leg(1)
  leg(-1)

  // —— Genitals (as requested — exaggerated) ——
  const genitals = new THREE.Group()
  genitals.name = 'genitals'
  genitals.position.set(0, 0.78, 0.12)
  root.add(genitals)

  // Scrotum
  add(genitals, new THREE.SphereGeometry(0.055, 20, 16), skinDark, 0.035, -0.02, 0.02)
  add(genitals, new THREE.SphereGeometry(0.055, 20, 16), skinDark, -0.035, -0.02, 0.02)
  add(genitals, new THREE.SphereGeometry(0.04, 16, 12), skinDark, 0, -0.04, 0.04)

  // Shaft — large, slightly angled forward/down
  const shaft = add(
    genitals,
    new THREE.CapsuleGeometry(0.045, 0.38, 8, 20),
    skin,
    0,
    -0.08,
    0.22,
    Math.PI / 2.4,
    0,
    0,
  )
  shaft.name = 'shaft'

  // Glans
  const glans = add(
    genitals,
    new THREE.SphereGeometry(0.055, 20, 16),
    mat(0xd4a07a, { roughness: 0.45 }),
    0,
    -0.18,
    0.42,
  )
  glans.name = 'glans'
  glans.scale.set(1, 0.85, 1.05)

  // Slight foreskin ridge
  add(
    genitals,
    new THREE.TorusGeometry(0.048, 0.012, 10, 24),
    skinDark,
    0,
    -0.14,
    0.36,
    Math.PI / 2.4,
    0,
    0,
  )

  // Ground shadow disc (subtle)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.001
  root.add(shadow)

  return root
}
