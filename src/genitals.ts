import * as THREE from 'three'

function mat(color: number, roughness = 0.5): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.02,
    flatShading: false,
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
  sx = 1,
  sy = 1,
  sz = 1,
) {
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, ry, rz)
  mesh.scale.set(sx, sy, sz)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

/**
 * Clean organic anatomy (no open scan shell → no black shard artifacts).
 * Same skin shading as the body so the join reads as one surface.
 */
export async function createGenitals(skinColor = 0xc68642): Promise<THREE.Group> {
  const root = new THREE.Group()
  root.name = 'genitals'

  const skin = mat(skinColor, 0.5)
  const darker = mat(0x9a6238, 0.58)
  const glansMat = mat(0xd4a07a, 0.4)

  // Pubic mound — blends into crotch
  add(root, new THREE.SphereGeometry(0.06, 32, 24), skin, 0, 0.015, 0.005, 0, 0, 0, 1.1, 0.5, 0.8)

  // Scrotum
  add(root, new THREE.SphereGeometry(0.04, 28, 22), darker, -0.03, -0.035, 0.02, 0, 0, 0.12, 1.05, 1.2, 1.05)
  add(root, new THREE.SphereGeometry(0.038, 28, 22), darker, 0.032, -0.038, 0.022, 0, 0, -0.1, 1.0, 1.15, 1.0)
  add(root, new THREE.SphereGeometry(0.028, 20, 16), darker, 0, -0.045, 0.03, 0, 0, 0, 1.35, 0.9, 1.05)

  // Shaft — lathe profile (organic, not a capsule)
  const shaftProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.032, 0.006),
    new THREE.Vector2(0.036, 0.03),
    new THREE.Vector2(0.035, 0.08),
    new THREE.Vector2(0.033, 0.14),
    new THREE.Vector2(0.032, 0.18),
    new THREE.Vector2(0.03, 0.2),
  ]
  const shaft = add(
    root,
    new THREE.LatheGeometry(shaftProfile, 48),
    skin,
    0,
    -0.02,
    0.04,
    Math.PI / 2 + 0.5,
    0,
    0,
  )
  shaft.name = 'shaft'

  // Glans
  const glansProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.026, 0.003),
    new THREE.Vector2(0.04, 0.01),
    new THREE.Vector2(0.038, 0.02),
    new THREE.Vector2(0.03, 0.035),
    new THREE.Vector2(0.016, 0.05),
    new THREE.Vector2(0.0, 0.058),
  ]
  const angle = 0.5
  const shaftLen = 0.2
  const glans = add(
    root,
    new THREE.LatheGeometry(glansProfile, 48),
    glansMat,
    0,
    -0.02 - Math.sin(angle) * shaftLen,
    0.04 + Math.cos(angle) * shaftLen,
    Math.PI / 2 + angle,
    0,
    0,
  )
  glans.name = 'glans'

  // Corona ring
  add(
    root,
    new THREE.TorusGeometry(0.034, 0.005, 12, 36),
    darker,
    0,
    glans.position.y + Math.sin(angle) * 0.008,
    glans.position.z - Math.cos(angle) * 0.008,
    Math.PI / 2 + angle,
    0,
    0,
  )

  root.scale.setScalar(1.05)
  return root
}
