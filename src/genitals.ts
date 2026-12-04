import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Real 3D body scan (We Are Beautiful 127818-PSRX-1, CC0).
 * GLB pre-aligned: base at origin, shaft along +Z (body forward).
 */
export async function createGenitals(skinColor = 0xc68642): Promise<THREE.Group> {
  const root = new THREE.Group()
  root.name = 'genitals'

  const loader = new GLTFLoader()
  const gltf = await loader.loadAsync('/models/penis-scan.glb')
  const scan = gltf.scene
  scan.name = 'penis-scan'

  const mat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.48,
    metalness: 0.03,
  })

  scan.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.material = mat
    }
  })

  // Mild downward hang from pubis; keep yaw/roll at 0 (straight on midline)
  scan.rotation.set(0.45, 0, 0)
  scan.position.set(0, 0, 0)
  scan.scale.setScalar(0.95)

  root.add(scan)
  return root
}
