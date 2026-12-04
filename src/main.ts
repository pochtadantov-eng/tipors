import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createMaleFigure } from './maleFigure'

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <canvas id="viewport"></canvas>
  <div class="hud">
    <header>
      <p class="eyebrow">3D Viewer</p>
      <h1>Male Figure</h1>
      <p class="hint">Тяни мышью — вращение · колесо — зум · правая кнопка — панорама</p>
    </header>
    <div class="controls">
      <label>
        Размер
        <input id="scale" type="range" min="80" max="160" value="100" />
      </label>
      <label>
        Поворот авто
        <input id="spin" type="checkbox" checked />
      </label>
      <button type="button" id="reset">Сброс камеры</button>
    </div>
  </div>
`

const canvas = document.querySelector<HTMLCanvasElement>('#viewport')!

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
})
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
renderer.outputColorSpace = THREE.SRGBColorSpace

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1410)
scene.fog = new THREE.Fog(0x1a1410, 6, 14)

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50)
camera.position.set(1.4, 1.2, 2.4)

const controls = new OrbitControls(camera, canvas)
controls.target.set(0, 0.95, 0)
controls.enableDamping = true
controls.minDistance = 1.2
controls.maxDistance = 6
controls.maxPolarAngle = Math.PI * 0.92
controls.update()

// Lights
const hemi = new THREE.HemisphereLight(0xffe8d6, 0x3a2a1c, 0.7)
scene.add(hemi)

const key = new THREE.DirectionalLight(0xfff0e0, 1.4)
key.position.set(2.5, 4, 2)
key.castShadow = true
key.shadow.mapSize.set(2048, 2048)
key.shadow.camera.near = 0.5
key.shadow.camera.far = 12
key.shadow.camera.left = -3
key.shadow.camera.right = 3
key.shadow.camera.top = 3
key.shadow.camera.bottom = -3
scene.add(key)

const fill = new THREE.DirectionalLight(0xb8c8ff, 0.45)
fill.position.set(-2, 2, -1)
scene.add(fill)

const rim = new THREE.DirectionalLight(0xffccaa, 0.35)
rim.position.set(0, 1.5, -3)
scene.add(rim)

// Floor
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(4, 64),
  new THREE.MeshStandardMaterial({
    color: 0x2a221c,
    roughness: 0.9,
    metalness: 0.05,
  }),
)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)

// Soft spotlight pool
const spot = new THREE.SpotLight(0xffddbb, 12, 10, Math.PI / 5, 0.45, 1.2)
spot.position.set(0, 4.5, 1.5)
spot.target.position.set(0, 0.9, 0)
spot.castShadow = true
scene.add(spot)
scene.add(spot.target)

const figure = createMaleFigure()
scene.add(figure)

const scaleInput = document.querySelector<HTMLInputElement>('#scale')!
const spinInput = document.querySelector<HTMLInputElement>('#spin')!
const resetBtn = document.querySelector<HTMLButtonElement>('#reset')!

const genitals = figure.getObjectByName('genitals')!

scaleInput.addEventListener('input', () => {
  const s = Number(scaleInput.value) / 100
  genitals.scale.setScalar(s)
})

resetBtn.addEventListener('click', () => {
  camera.position.set(1.4, 1.2, 2.4)
  controls.target.set(0, 0.95, 0)
  controls.update()
})

function resize() {
  const w = window.innerWidth
  const h = window.innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h, false)
}
window.addEventListener('resize', resize)
resize()

const clock = new THREE.Clock()

function frame() {
  const dt = clock.getDelta()
  if (spinInput.checked) {
    figure.rotation.y += dt * 0.35
  }
  controls.update()
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}
frame()
