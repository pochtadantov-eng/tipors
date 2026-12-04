import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createMaleFigure } from './maleFigure'

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <canvas id="viewport"></canvas>
  <div class="hud">
    <header>
      <p class="eyebrow">3D Viewer · 18+</p>
      <h1>Male Figure</h1>
      <p class="hint">Тело MakeHuman CC0 + чистая анатомия. Тяни — вращение · колесо — зум</p>
      <p id="status" class="status">Загрузка модели…</p>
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
const statusEl = document.querySelector<HTMLParagraphElement>('#status')!

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
})
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
renderer.outputColorSpace = THREE.SRGBColorSpace

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1410)
scene.fog = new THREE.Fog(0x1a1410, 7, 16)

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50)
camera.position.set(0.85, 1.0, 1.7)

const controls = new OrbitControls(camera, canvas)
controls.target.set(0, 0.92, 0)
controls.enableDamping = true
controls.minDistance = 1.1
controls.maxDistance = 8
controls.maxPolarAngle = Math.PI * 0.92
controls.update()

const hemi = new THREE.HemisphereLight(0xffe8d6, 0x2a221c, 0.85)
scene.add(hemi)

const key = new THREE.DirectionalLight(0xfff2e4, 1.15)
key.position.set(2.2, 4.2, 2.4)
key.castShadow = true
key.shadow.mapSize.set(2048, 2048)
key.shadow.bias = -0.00025
key.shadow.normalBias = 0.035
key.shadow.camera.near = 0.5
key.shadow.camera.far = 14
key.shadow.camera.left = -3
key.shadow.camera.right = 3
key.shadow.camera.top = 3
key.shadow.camera.bottom = -3
scene.add(key)

const fill = new THREE.DirectionalLight(0xc8d4ff, 0.4)
fill.position.set(-2.2, 2.2, -1.2)
scene.add(fill)

const rim = new THREE.DirectionalLight(0xffd0b0, 0.3)
rim.position.set(0, 1.8, -3)
scene.add(rim)

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(4, 64),
  new THREE.MeshStandardMaterial({
    color: 0x2a221c,
    roughness: 0.92,
    metalness: 0.04,
  }),
)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)

const scaleInput = document.querySelector<HTMLInputElement>('#scale')!
const spinInput = document.querySelector<HTMLInputElement>('#spin')!
const resetBtn = document.querySelector<HTMLButtonElement>('#reset')!

let figure: THREE.Group | null = null
let genitals: THREE.Group | null = null
let spinning = true

spinInput.addEventListener('change', () => {
  spinning = spinInput.checked
})

scaleInput.addEventListener('input', () => {
  if (!genitals) return
  genitals.scale.setScalar(Number(scaleInput.value) / 100)
})

resetBtn.addEventListener('click', () => {
  camera.position.set(0.85, 1.0, 1.7)
  controls.target.set(0, 0.92, 0)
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
  if (spinning && figure) figure.rotation.y += dt * 0.3
  controls.update()
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}
frame()

createMaleFigure()
  .then(({ root, genitals: g }) => {
    figure = root
    genitals = g
    scene.add(root)
    statusEl.textContent = 'Готово · тело MakeHuman + анатомия'
  })
  .catch((err: unknown) => {
    console.error(err)
    statusEl.textContent = 'Не удалось загрузить модель'
    statusEl.classList.add('error')
  })
