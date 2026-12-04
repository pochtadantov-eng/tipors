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
      <p class="hint">Тело MakeHuman CC0 + реальный 3D-скан анатомии (We Are Beautiful CC0). Тяни — вращение · колесо — зум</p>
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
camera.position.set(1.6, 1.15, 2.6)

const controls = new OrbitControls(camera, canvas)
controls.target.set(0, 0.95, 0)
controls.enableDamping = true
controls.minDistance = 1.2
controls.maxDistance = 8
controls.maxPolarAngle = Math.PI * 0.92
controls.update()

const hemi = new THREE.HemisphereLight(0xffe8d6, 0x3a2a1c, 0.75)
scene.add(hemi)

const key = new THREE.DirectionalLight(0xfff0e0, 1.45)
key.position.set(2.5, 4, 2)
key.castShadow = true
key.shadow.mapSize.set(2048, 2048)
key.shadow.camera.near = 0.5
key.shadow.camera.far = 14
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

const spot = new THREE.SpotLight(0xffddbb, 14, 12, Math.PI / 5, 0.45, 1.2)
spot.position.set(0, 4.5, 1.5)
spot.target.position.set(0, 0.9, 0)
spot.castShadow = true
scene.add(spot)
scene.add(spot.target)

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
  const s = Number(scaleInput.value) / 100
  genitals.scale.setScalar(s)
})

resetBtn.addEventListener('click', () => {
  camera.position.set(1.6, 1.15, 2.6)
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
  if (spinning && figure) {
    figure.rotation.y += dt * 0.35
  }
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
    statusEl.textContent = 'Готово · тело MakeHuman + скан We Are Beautiful'
  })
  .catch((err: unknown) => {
    console.error(err)
    statusEl.textContent = 'Не удалось загрузить модель'
    statusEl.classList.add('error')
  })
