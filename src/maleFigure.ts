import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createGenitals } from './genitals'

export type MaleFigureHandle = {
  root: THREE.Group
  genitals: THREE.Group
}

function bakeSkinned(root: THREE.Object3D, material: THREE.Material) {
  const toReplace: THREE.SkinnedMesh[] = []
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      toReplace.push(obj as THREE.SkinnedMesh)
    }
  })

  for (const skinned of toReplace) {
    // Geometry is already in bind pose — use a static mesh to avoid skinning artifacts
    const geo = skinned.geometry.clone()
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, material)
    mesh.name = skinned.name || 'body-part'
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.position.copy(skinned.position)
    mesh.quaternion.copy(skinned.quaternion)
    mesh.scale.copy(skinned.scale)
    skinned.updateWorldMatrix(true, false)
    if (skinned.parent) {
      skinned.parent.add(mesh)
      skinned.parent.remove(skinned)
    }
  }

  // Non-skinned meshes
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !(obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const mesh = obj as THREE.Mesh
      mesh.material = material
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.geometry.computeVertexNormals()
    }
  })
}

/**
 * MakeHuman CC0 male body + clean organic anatomy (scan removed — it caused artifacts).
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
    roughness: 0.52,
    metalness: 0.03,
    flatShading: false,
  })

  bakeSkinned(body, skinMat)

  // Drop skeleton helpers / empty bones clutter
  const kill: THREE.Object3D[] = []
  body.traverse((obj) => {
    if ((obj as THREE.Bone).isBone || obj.type === 'Bone') kill.push(obj)
  })
  for (const b of kill) b.removeFromParent()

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
  // Pubic front on fitted mesh ≈ (0, 0.94, -0.017)
  genitals.position.set(0, fitted.min.y + height * 0.52, -0.02)
  root.add(genitals)

  return { root, genitals }
}
