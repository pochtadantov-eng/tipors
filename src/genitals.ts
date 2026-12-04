import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Real 3D body scan (We Are Beautiful 127818-PSRX-1, CC0).
 * GLB is pre-aligned: base at origin, shaft along +Z (forward).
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

  // Straight forward, slight downward hang — no yaw/roll (was causing sideways tilt)
  scan.rotation.set(0.55, 0, 0)
  scan.position.set(0, -0.01, 0.01)
  scan.scale.setScalar(1.0)

  root.add(scan)
  return root
}
