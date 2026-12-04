import * as THREE from 'three'

function lathe(points: THREE.Vector2[], segments = 48): THREE.LatheGeometry {
  return new THREE.LatheGeometry(points, segments)
}

function skinMat(color: number, roughness = 0.52): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.02,
    flatShading: false,
  })
}

/**
 * Organic adult male anatomy (lathe profiles, not capsules).
 * Units: metres, resting / semi-erect forward hang.
 */
export function createGenitals(skinColor = 0xc68642): THREE.Group {
  const root = new THREE.Group()
  root.name = 'genitals'

  const skin = skinMat(skinColor, 0.5)
  const darker = skinMat(0x9a6238, 0.58)
  const glansMat = skinMat(0xd9a078, 0.38)
  const pubic = skinMat(0xb57848, 0.62)

  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = true
    m.receiveShadow = true
    return m
  }

  // —— Pubic mound (blends into crotch) ——
  const mound = mesh(new THREE.SphereGeometry(0.055, 24, 18), pubic)
  mound.scale.set(1.15, 0.55, 0.85)
  mound.position.set(0, 0.02, 0.01)
  root.add(mound)

  // —— Scrotum (asymmetric ovals + bridge) ——
  const sac = new THREE.Group()
  sac.position.set(0, -0.035, 0.02)

  const left = mesh(new THREE.SphereGeometry(0.042, 28, 22), darker)
  left.scale.set(1.05, 1.25, 1.1)
  left.position.set(-0.032, -0.01, 0.01)
  left.rotation.z = 0.15
  sac.add(left)

  const right = mesh(new THREE.SphereGeometry(0.04, 28, 22), darker)
  right.scale.set(1.0, 1.2, 1.05)
  right.position.set(0.034, -0.015, 0.012)
  right.rotation.z = -0.12
  sac.add(right)

  const bridge = mesh(new THREE.SphereGeometry(0.03, 20, 16), darker)
  bridge.scale.set(1.4, 0.9, 1.1)
  bridge.position.set(0, -0.02, 0.025)
  sac.add(bridge)

  root.add(sac)

  // —— Shaft (lathe: root → mid → under corona) ——
  // Profile in XZ plane, lathed around Y; then rotated to hang forward/down
  const shaftProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.034, 0.008),
    new THREE.Vector2(0.038, 0.04),
    new THREE.Vector2(0.036, 0.1),
    new THREE.Vector2(0.034, 0.16),
    new THREE.Vector2(0.033, 0.2),
    new THREE.Vector2(0.032, 0.22),
  ]
  const shaftGeo = lathe(shaftProfile, 56)
  shaftGeo.computeVertexNormals()
  const shaft = mesh(shaftGeo, skin)
  shaft.name = 'shaft'
  // Hang ~35° below horizontal, slight natural curve via group tilt
  shaft.rotation.x = Math.PI / 2 + 0.55
  shaft.position.set(0, -0.02, 0.045)
  root.add(shaft)

  // —— Corona / glans (classic acorn lathe) ——
  const glansProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.028, 0.004),
    new THREE.Vector2(0.042, 0.012), // corona flare
    new THREE.Vector2(0.04, 0.02),
    new THREE.Vector2(0.034, 0.035),
    new THREE.Vector2(0.022, 0.05),
    new THREE.Vector2(0.01, 0.06),
    new THREE.Vector2(0.0, 0.065),
  ]
  const glansGeo = lathe(glansProfile, 56)
  glansGeo.computeVertexNormals()
  const glans = mesh(glansGeo, glansMat)
  glans.name = 'glans'
  glans.rotation.x = Math.PI / 2 + 0.55
  // Tip of shaft along local Y after rotation ≈ length * dir
  const shaftLen = 0.22
  const angle = 0.55
  glans.position.set(
    0,
    -0.02 - Math.sin(angle) * shaftLen,
    0.045 + Math.cos(angle) * shaftLen,
  )
  root.add(glans)

  // Foreskin / corona ring hint
  const ring = mesh(new THREE.TorusGeometry(0.036, 0.006, 14, 40), darker)
  ring.rotation.x = Math.PI / 2 + 0.55
  ring.position.copy(glans.position)
  ring.position.y += Math.sin(angle) * 0.01
  ring.position.z -= Math.cos(angle) * 0.01
  root.add(ring)

  // Meatus
  const meatus = mesh(new THREE.SphereGeometry(0.005, 10, 8), darker)
  meatus.scale.set(0.7, 1.4, 0.5)
  meatus.position.set(
    0,
    glans.position.y - Math.sin(angle) * 0.062,
    glans.position.z + Math.cos(angle) * 0.062,
  )
  root.add(meatus)

  // Overall resting size — adult, slightly large but proportional (metres)
  root.scale.setScalar(1.15)

  return root
}
