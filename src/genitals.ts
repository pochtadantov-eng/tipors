import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Real 3D body scan (We Are Beautiful 127818-PSRX-1, CC0).
 * GLB: base at origin, shaft along +Z, cut-plane trimmed.
 */
export async function createGenitals(skinColor = 0xc68642): Promise<THREE.Group> {
  const root = new THREE.Group()
  root.name = 'genitals'

  const loader = new GLTFLoader()
  const gltf = await loader.loadAsync(`/models/penis-scan.glb?v=7`)
  const scan = gltf.scene
  scan.name = 'penis-scan'

  const mat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.48,
    metalness: 0.03,
    side: THREE.FrontSide,
  })

  scan.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.material = mat
      mesh.geometry.computeVertexNormals()
    }
  })

  // Hang slightly down from pubis; keep on midline (no yaw/roll)
  scan.rotation.set(0.45, 0, 0)
  scan.position.set(0, 0, -0.015)
  scan.scale.setScalar(1.0)

  root.add(scan)
  return root
}
