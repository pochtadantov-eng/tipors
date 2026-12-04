import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createGenitals } from './genitals'

export type MaleFigureHandle = {
  root: THREE.Group
  genitals: THREE.Group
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

  body.updateMatrixWorld(true)
  const fitted = new THREE.Box3().setFromObject(body)
  const height = fitted.max.y - fitted.min.y

  const genitals = await createGenitals(skin)
  // Dead-center on midline, pubic height
  genitals.position.set(0, fitted.min.y + height * 0.492, 0.06)
  genitals.rotation.set(0, 0, 0)
  root.add(genitals)

  return { root, genitals }
}
