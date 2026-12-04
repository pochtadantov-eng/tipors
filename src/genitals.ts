import * as THREE from 'three'

/** Detailed genital assembly to attach onto a nude base mesh. */
export function createGenitals(skinColor = 0xc68642): THREE.Group {
  const root = new THREE.Group()
  root.name = 'genitals'

  const skin = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.48,
    metalness: 0.02,
  })
  const darker = new THREE.MeshStandardMaterial({
    color: 0xa86b35,
    roughness: 0.55,
    metalness: 0.02,
  })
  const glansMat = new THREE.MeshStandardMaterial({
    color: 0xd4a07a,
    roughness: 0.4,
    metalness: 0.03,
  })

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ) => {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    mesh.scale.set(sx, sy, sz)
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }

  // Scrotum
  add(new THREE.SphereGeometry(0.038, 24, 18), darker, 0.028, -0.01, 0.015, 0, 0, 0, 1, 1.15, 1.05)
  add(new THREE.SphereGeometry(0.038, 24, 18), darker, -0.028, -0.01, 0.015, 0, 0, 0, 1, 1.15, 1.05)
  add(new THREE.SphereGeometry(0.028, 16, 12), darker, 0, -0.028, 0.03)

  // Shaft — large, forward/down
  const shaft = add(
    new THREE.CapsuleGeometry(0.032, 0.28, 10, 24),
    skin,
    0,
    -0.05,
    0.16,
    Math.PI / 2.35,
    0,
    0,
  )
  shaft.name = 'shaft'

  // Ridge
  add(new THREE.TorusGeometry(0.034, 0.008, 12, 28), darker, 0, -0.1, 0.265, Math.PI / 2.35, 0, 0)

  // Glans
  const glans = add(new THREE.SphereGeometry(0.04, 24, 18), glansMat, 0, -0.13, 0.31, 0, 0, 0, 1, 0.82, 1.08)
  glans.name = 'glans'

  // Meatus hint
  add(new THREE.SphereGeometry(0.006, 8, 8), darker, 0, -0.145, 0.345)

  return root
}
