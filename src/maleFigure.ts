import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createGenitals } from './genitals'

export type MaleFigureHandle = {
  root: THREE.Group
  genitals: THREE.Group
}

/** Find pubic attachment on the fitted body mesh (midline, front of pelvis). */
function findPubicAnchor(body: THREE.Object3D): THREE.Vector3 {
  const pos = new THREE.Vector3()
  let best: THREE.Vector3 | null = null
  let bestScore = -Infinity

  body.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(body)
  const y0 = box.min.y
  const h = box.max.y - box.min.y

  body.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const geom = mesh.geometry
    const attr = geom.attributes.position
    if (!attr) return

    for (let i = 0; i < attr.count; i++) {
      pos.fromBufferAttribute(attr, i)
      mesh.localToWorld(pos)

      const yNorm = (pos.y - y0) / h
      // Pelvis / pubic band
      if (yNorm < 0.48 || yNorm > 0.54) continue
      if (Math.abs(pos.x) > 0.04) continue

      // Prefer most forward (max z) and near midline
      const score = pos.z * 2 - Math.abs(pos.x) * 3
      if (score > bestScore) {
        bestScore = score
        best = pos.clone()
      }
    }
  })

  if (best) return best

  // Fallback if sampling fails
  return new THREE.Vector3(0, y0 + h * 0.51, box.max.z * 0.15)
}

/**
 * MakeHuman CC0 male body + real We Are Beautiful CC0 genital scan.
 */
export async function createMaleFigure(): Promise<MaleFigureHandle> {
  const root = new THREE.Group()
  root.name = 'MaleFigure'

  const loader = new GLTFLoader()
  const gltf = await loader.loadAsync('/models/male-base.glb')
  const body = gltf.scene
  body.name = 'body'

  const skin = 0xc68642

  body.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
          m.color.set(skin)
          m.roughness = 0.55
          m.metalness = 0.04
          m.needsUpdate = true
        } else if (m instanceof THREE.MeshBasicMaterial) {
          m.color.set(skin)
        }
      }
    }
  })

  body.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(body)
  const center = new THREE.Vector3()
  box.getCenter(center)

  body.position.x -= center.x
  body.position.z -= center.z
  body.position.y -= box.min.y

  root.add(body)

  const anchor = findPubicAnchor(body)
  const genitals = await createGenitals(skin)
  // Sit flush on pubic surface (nudge slightly into mesh so it doesn't float)
  genitals.position.set(anchor.x, anchor.y - 0.02, anchor.z - 0.01)
  genitals.rotation.set(0, 0, 0)
  root.add(genitals)

  return { root, genitals }
}
