import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Real 3D body scan (We Are Beautiful 127818-PSRX-1, CC0) —
 * not a procedural / drawn mesh.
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

  // Scan: shaft extends roughly +X/+Z from base. Orient to hang forward/down on standing male.
  scan.rotation.set(-0.35, Math.PI / 2, 0.15)
  scan.position.set(0, -0.02, 0.02)
  // Slightly large adult scale (scan is real-world ~18 cm erect)
  scan.scale.setScalar(1.05)

  root.add(scan)
  return root
}
