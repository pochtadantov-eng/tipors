import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createGenitals } from './genitals'

export type MaleFigureHandle = {
  root: THREE.Group
  genitals: THREE.Group
}

/**
 * Loads a real MakeHuman-based adult male mesh (CC0) and attaches anatomy.
 */
export async function createMaleFigure(): Promise<MaleFigureHandle> {
  const root = new THREE.Group()
  root.name = 'MaleFigure'

  const loader = new GLTFLoader()
  const gltf = await loader.loadAsync('/models/male-base.glb')
  const body = gltf.scene
  body.name = 'body'

  // Skin tone + shadows on the base mesh
  body.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
          m.color.set(0xc68642)
          m.roughness = 0.55
          m.metalness = 0.04
          m.needsUpdate = true
        } else if (m instanceof THREE.MeshBasicMaterial) {
          m.color.set(0xc68642)
        }
      }
    }
  })

  // Fit: MakeHuman is ~1.79m with feet at y=0
  body.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(body)
  const size = new THREE.Vector3()
  box.getSize(size)
  const center = new THREE.Vector3()
  box.getCenter(center)

  // Center on X/Z, keep feet on ground
  body.position.x -= center.x
  body.position.z -= center.z
  body.position.y -= box.min.y

  root.add(body)

  // Recompute after shift for genital placement
  body.updateMatrixWorld(true)
  const fitted = new THREE.Box3().setFromObject(body)
  const height = fitted.max.y - fitted.min.y

  const genitals = createGenitals(0xc68642)
  // Pubic attachment on MakeHuman A-pose male (~49% height, slightly forward of pelvis)
  genitals.position.set(0, fitted.min.y + height * 0.495, 0.07)
  genitals.rotation.x = -0.08
  root.add(genitals)

  return { root, genitals }
}
