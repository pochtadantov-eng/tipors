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
  const skinMat = new THREE.MeshStandardMaterial({
    color: skin,
    roughness: 0.55,
    metalness: 0.04,
  })

  body.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.material = skinMat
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

  // Empirically measured pubic front on this MakeHuman mesh (fitted coords):
  // ~ (0, 0.92, -0.024). Push base slightly into the torso so it doesn't float.
  const genitals = await createGenitals(skin)
  // Pubic front of this mesh ≈ y=0.92, z=-0.024; bury the truncated base into the torso
  genitals.position.set(0, fitted.min.y + height * 0.508, -0.028)
  genitals.rotation.set(0, 0, 0)
  root.add(genitals)

  return { root, genitals }
}
