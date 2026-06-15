<template>
  <div class="vision-app">
    <!-- Header -->
    <header class="header">
      <div class="header-left">
        <button class="burger-menu" @click="toggleSidebar">
          <span></span>
          <span></span>
          <span></span>
        </button>
        <h1 class="logo">Vision</h1>
      </div>
      <div class="header-right">
        <button class="login-btn" @click="showLoginModal = true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
            <circle cx="12" cy="7" r="4"></circle>
          </svg>
          <span>Войти</span>
        </button>
      </div>
    </header>

    <!-- Sidebar Menu -->
    <div class="sidebar" :class="{ 'open': isSidebarOpen }">
      <div class="sidebar-header">
        <h3>Меню</h3>
        <button class="close-btn" @click="toggleSidebar">×</button>
      </div>
      <div class="sidebar-menu">
        <div class="menu-section">
          <h4>Инструменты</h4>
          <ul>
            <li @click="setTool('move')">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M5 3L3 5L7 9L5 3Z"/>
                <path d="M19 3L21 5L17 9L19 3Z"/>
                <path d="M5 19L3 21L7 17L5 19Z"/>
                <path d="M19 19L21 21L17 17L19 19Z"/>
              </svg>
              Перемещать
            </li>
            <li @click="setTool('point')">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="3"/>
              </svg>
              Точка
            </li>
            <li @click="setTool('pyramid')">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="12 2 22 20 2 20 12 2"/>
              </svg>
              Пирамида
            </li>
          </ul>
        </div>
        <div class="menu-section">
          <h4>Настройки</h4>
          <ul>
            <li @click="showSettings = true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="3"/>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
              </svg>
              Настройки
            </li>
            <li>
              <a href="#" @click.prevent="showHelp = true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="12" cy="12" r="10"/>
                  <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
                  <line x1="12" y1="17" x2="12.01" y2="17"/>
                </svg>
                Help & Feedback
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Toolbar Left -->
    <div class="toolbar">
      <button 
        v-for="tool in tools" 
        :key="tool.id"
        :class="['tool-btn', { active: currentTool === tool.id }]"
        @click="setTool(tool.id)"
        :title="tool.name"
      >
        <span class="tool-icon">{{ tool.symbol }}</span>
      </button>
    </div>

    <!-- Camera Controls (Bottom Right) -->
    <div class="camera-controls">
      <button 
        class="cam-btn" 
        :class="{ active: isCameraMoved }"
        @click="resetCamera"
        title="Вернуться в начальное положение"
      >
        🏠
      </button>
      <button class="cam-btn" @click="zoomIn" title="Приблизить">
        🔍+
      </button>
      <button class="cam-btn" @click="zoomOut" title="Отдалить">
        🔍-
      </button>
    </div>

    <!-- 3D Canvas -->
    <div ref="canvasContainer" class="canvas-container"></div>

    <!-- Parameter Modal -->
    <div v-if="showParamModal" class="modal-overlay" @click.self="closeParamModal">
      <div class="modal-content">
        <div class="modal-header">
          <h3>{{ getToolName(currentTool) }}</h3>
          <button class="modal-close" @click="closeParamModal">×</button>
        </div>
        <div class="modal-body">
          <div v-if="currentTool === 'sphere'" class="param-form">
            <div class="form-group">
              <label>Радиус:</label>
              <input type="number" v-model.number="sphereParams.radius" step="0.1">
            </div>
            <div class="form-group">
              <label>Центр (X, Y, Z):</label>
              <div class="coord-inputs">
                <input type="number" v-model.number="sphereParams.center.x" step="0.5" placeholder="X">
                <input type="number" v-model.number="sphereParams.center.y" step="0.5" placeholder="Y">
                <input type="number" v-model.number="sphereParams.center.z" step="0.5" placeholder="Z">
              </div>
            </div>
            <div class="form-group">
              <label>Буква центра:</label>
              <input type="text" v-model="sphereParams.label" maxlength="1" style="width: 60px;">
            </div>
            <button class="create-btn" @click="createSphere">Создать</button>
          </div>

          <div v-if="currentTool === 'cube'" class="param-form">
            <div class="form-group">
              <label>Сторона:</label>
              <input type="number" v-model.number="cubeParams.side" step="0.1">
            </div>
            <div class="form-group">
              <label>Центр (X, Y, Z):</label>
              <div class="coord-inputs">
                <input type="number" v-model.number="cubeParams.center.x" step="0.5" placeholder="X">
                <input type="number" v-model.number="cubeParams.center.y" step="0.5" placeholder="Y">
                <input type="number" v-model.number="cubeParams.center.z" step="0.5" placeholder="Z">
              </div>
            </div>
            <button class="create-btn" @click="createCube">Создать</button>
          </div>

          <div v-if="currentTool === 'cylinder'" class="param-form">
            <div class="form-group">
              <label>Радиус:</label>
              <input type="number" v-model.number="cylinderParams.radius" step="0.1">
            </div>
            <div class="form-group">
              <label>Высота:</label>
              <input type="number" v-model.number="cylinderParams.height" step="0.1">
            </div>
            <div class="form-group">
              <label>Центр основания (X, Y, Z):</label>
              <div class="coord-inputs">
                <input type="number" v-model.number="cylinderParams.center.x" step="0.5" placeholder="X">
                <input type="number" v-model.number="cylinderParams.center.y" step="0.5" placeholder="Y">
                <input type="number" v-model.number="cylinderParams.center.z" step="0.5" placeholder="Z">
              </div>
            </div>
            <button class="create-btn" @click="createCylinder">Создать</button>
          </div>

          <div v-if="currentTool === 'cone'" class="param-form">
            <div class="form-group">
              <label>Радиус:</label>
              <input type="number" v-model.number="coneParams.radius" step="0.1">
            </div>
            <div class="form-group">
              <label>Высота:</label>
              <input type="number" v-model.number="coneParams.height" step="0.1">
            </div>
            <div class="form-group">
              <label>Центр основания (X, Y, Z):</label>
              <div class="coord-inputs">
                <input type="number" v-model.number="coneParams.center.x" step="0.5" placeholder="X">
                <input type="number" v-model.number="coneParams.center.y" step="0.5" placeholder="Y">
                <input type="number" v-model.number="coneParams.center.z" step="0.5" placeholder="Z">
              </div>
            </div>
            <button class="create-btn" @click="createCone">Создать</button>
          </div>

          <div v-if="currentTool === 'point'" class="param-form">
            <div class="form-group">
              <label>Координаты (X, Y, Z):</label>
              <div class="coord-inputs">
                <input type="number" v-model.number="pointParams.x" step="0.5" placeholder="X">
                <input type="number" v-model.number="pointParams.y" step="0.5" placeholder="Y">
                <input type="number" v-model.number="pointParams.z" step="0.5" placeholder="Z">
              </div>
            </div>
            <button class="create-btn" @click="createPoint">Создать точку</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Login Modal -->
    <div v-if="showLoginModal" class="modal-overlay" @click.self="showLoginModal = false">
      <div class="modal-content login-modal">
        <div class="modal-header">
          <h3>Вход в аккаунт</h3>
          <button class="modal-close" @click="showLoginModal = false">×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>Email:</label>
            <input type="email" v-model="loginForm.email">
          </div>
          <div class="form-group">
            <label>Пароль:</label>
            <input type="password" v-model="loginForm.password">
          </div>
          <button class="create-btn" @click="handleLogin">Войти</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'

// Types
interface Tool {
  id: string
  name: string
  symbol: string
}

interface Point3D {
  x: number
  y: number
  z: number
}

// State
const canvasContainer = ref<HTMLDivElement>()
const isSidebarOpen = ref(false)
const showParamModal = ref(false)
const showLoginModal = ref(false)
const showSettings = ref(false)
const showHelp = ref(false)
const currentTool = ref('move')
const isCameraMoved = ref(false)
const defaultCameraPosition = new THREE.Vector3(15, 12, 20)
const defaultCameraTarget = new THREE.Vector3(0, 0, 0)

// Three.js variables
let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let labelRenderer: CSS2DRenderer
let controls: OrbitControls
let animationId: number
let axisLabels: CSS2DObject[] = []

// Parameter state
const sphereParams = ref({
  radius: 1,
  center: { x: 0, y: 0, z: 0 },
  label: 'O'
})

const cubeParams = ref({
  side: 1,
  center: { x: 0, y: 0, z: 0 }
})

const cylinderParams = ref({
  radius: 0.5,
  height: 1,
  center: { x: 0, y: 0, z: 0 }
})

const coneParams = ref({
  radius: 0.5,
  height: 1,
  center: { x: 0, y: 0, z: 0 }
})

const pointParams = ref({
  x: 0,
  y: 0,
  z: 0
})

const loginForm = ref({
  email: '',
  password: ''
})

// Tools list
const tools: Tool[] = [
  { id: 'move', name: 'Перемещать', symbol: '✋' },
  { id: 'point', name: 'Точка', symbol: '•' },
  { id: 'sphere', name: 'Сфера', symbol: '⚪' },
  { id: 'cube', name: 'Куб', symbol: '⬛' },
  { id: 'cylinder', name: 'Цилиндр', symbol: '⭕' },
  { id: 'cone', name: 'Конус', symbol: '▲' },
  { id: 'pyramid', name: 'Пирамида', symbol: '🔺' },
  { id: 'prism', name: 'Призма', symbol: '▯' },
  { id: 'tetrahedron', name: 'Тетраэдр', symbol: '◆' },
  { id: 'parallelepiped', name: 'Параллелепипед', symbol: '▮' },
  { id: 'plane', name: 'Плоскость', symbol: '⌧' },
  { id: 'line', name: 'Прямая', symbol: '⎯' },
  { id: 'perpendicular', name: 'Перпендикуляр', symbol: '⟂' },
  { id: 'bisector', name: 'Биссектриса', symbol: '∠' },
  { id: 'distance', name: 'Длина', symbol: '↔' },
  { id: 'angle', name: 'Угол', symbol: '∡' },
  { id: 'area', name: 'Площадь', symbol: '⌗' },
  { id: 'volume', name: 'Объём', symbol: '⎔' }
]

// Helper functions
const toggleSidebar = () => {
  isSidebarOpen.value = !isSidebarOpen.value
}

const setTool = (toolId: string) => {
  currentTool.value = toolId
  if (toolId !== 'move') {
    showParamModal.value = true
  } else {
    showParamModal.value = false
  }
}

const getToolName = (toolId: string) => {
  const tool = tools.find(t => t.id === toolId)
  return tool ? tool.name : 'Инструмент'
}

const closeParamModal = () => {
  showParamModal.value = false
  currentTool.value = 'move'
}

// Camera control functions
const resetCamera = () => {
  camera.position.copy(defaultCameraPosition)
  controls.target.copy(defaultCameraTarget)
  controls.update()
  isCameraMoved.value = false
  updateAxisLabels()
}

const zoomIn = () => {
  const direction = new THREE.Vector3().subVectors(camera.position, controls.target).normalize()
  const newPosition = camera.position.clone().sub(direction.multiplyScalar(1.5))
  if (newPosition.length() > 2) {
    camera.position.copy(newPosition)
    controls.update()
    isCameraMoved.value = true
    updateAxisLabels()
  }
}

const zoomOut = () => {
  const direction = new THREE.Vector3().subVectors(camera.position, controls.target).normalize()
  const newPosition = camera.position.clone().add(direction.multiplyScalar(1.5))
  if (newPosition.length() < 800) {
    camera.position.copy(newPosition)
    controls.update()
    isCameraMoved.value = true
    updateAxisLabels()
  }
}

// Get step size based on camera distance
const getStepSize = (distance: number): number => {
  if (distance < 15) return 1
  if (distance < 30) return 2
  if (distance < 60) return 5
  if (distance < 120) return 10
  if (distance < 250) return 25
  if (distance < 500) return 50
  return 100
}

// Update axis labels based on camera distance
const updateAxisLabels = () => {
  const distance = camera.position.length()
  const step = getStepSize(distance)
  const range = Math.min(500, Math.max(50, Math.floor(200 / step) * step))
  
  // Remove old labels
  axisLabels.forEach(label => {
    scene.remove(label)
  })
  axisLabels = []
  
  // Create new labels with appropriate step
  for (let i = -range; i <= range; i += step) {
    if (Math.abs(i) < 0.1) continue
    
    const opacity = Math.min(1, 200 / distance) * (step === 1 ? 1 : 0.8)
    const fontSize = Math.max(8, Math.min(14, 200 / distance))
    
    const divX = document.createElement('div')
    divX.textContent = i.toString()
    divX.style.color = '#ff8888'
    divX.style.fontSize = `${fontSize}px`
    divX.style.opacity = opacity.toString()
    divX.style.textShadow = '1px 1px 0px rgba(0,0,0,0.5)'
    const labelX = new CSS2DObject(divX)
    labelX.position.set(i, -0.2, 0)
    scene.add(labelX)
    axisLabels.push(labelX)
    
    const divZ = document.createElement('div')
    divZ.textContent = i.toString()
    divZ.style.color = '#8888ff'
    divZ.style.fontSize = `${fontSize}px`
    divZ.style.opacity = opacity.toString()
    divZ.style.textShadow = '1px 1px 0px rgba(0,0,0,0.5)'
    const labelZ = new CSS2DObject(divZ)
    labelZ.position.set(0, -0.2, i)
    scene.add(labelZ)
    axisLabels.push(labelZ)
    
    if (Math.abs(i) <= 20 || step <= 5) {
      const divY = document.createElement('div')
      divY.textContent = i.toString()
      divY.style.color = '#88ff88'
      divY.style.fontSize = `${fontSize}px`
      divY.style.opacity = opacity.toString()
      divY.style.textShadow = '1px 1px 0px rgba(0,0,0,0.5)'
      const labelY = new CSS2DObject(divY)
      labelY.position.set(-0.3, i, 0)
      scene.add(labelY)
      axisLabels.push(labelY)
    }
  }
}

// Three.js setup
const initThreeJS = () => {
  if (!canvasContainer.value) return

  // Scene
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x1a1a2e)
  scene.fog = new THREE.FogExp2(0x1a1a2e, 0.0005)

  // Camera - increased max distance
  camera = new THREE.PerspectiveCamera(45, canvasContainer.value.clientWidth / canvasContainer.value.clientHeight, 0.1, 2000)
  camera.position.copy(defaultCameraPosition)
  camera.lookAt(0, 0, 0)

  // Renderers
  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(canvasContainer.value.clientWidth, canvasContainer.value.clientHeight)
  renderer.shadowMap.enabled = true
  renderer.setPixelRatio(window.devicePixelRatio)
  canvasContainer.value.appendChild(renderer.domElement)

  labelRenderer = new CSS2DRenderer()
  labelRenderer.setSize(canvasContainer.value.clientWidth, canvasContainer.value.clientHeight)
  labelRenderer.domElement.style.position = 'absolute'
  labelRenderer.domElement.style.top = '0px'
  labelRenderer.domElement.style.left = '0px'
  labelRenderer.domElement.style.pointerEvents = 'none'
  canvasContainer.value.appendChild(labelRenderer.domElement)

  // Controls with extended limits
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.05
  controls.rotateSpeed = 1.0
  controls.zoomSpeed = 1.2
  controls.panSpeed = 0.8
  controls.enableZoom = true
  controls.zoomSpeed = 1.5
  controls.minDistance = 1.5
  controls.maxDistance = 800
  
  // Track camera movement for reset button
  controls.addEventListener('start', () => {
    isCameraMoved.value = true
  })
  controls.addEventListener('change', () => {
    updateAxisLabels()
  })

  // Lighting
  const ambientLight = new THREE.AmbientLight(0x404060)
  scene.add(ambientLight)
  
  const directionalLight = new THREE.DirectionalLight(0xffffff, 1)
  directionalLight.position.set(5, 10, 7)
  directionalLight.castShadow = true
  directionalLight.receiveShadow = true
  scene.add(directionalLight)
  
  const backLight = new THREE.DirectionalLight(0xffffff, 0.5)
  backLight.position.set(-5, 0, -5)
  scene.add(backLight)
  
  const fillLight = new THREE.PointLight(0x4466cc, 0.3)
  fillLight.position.set(0, 5, 0)
  scene.add(fillLight)

  // Extended grid helper (larger range)
  const gridHelper = new THREE.GridHelper(400, 80, 0x888888, 0x444444)
  gridHelper.position.y = -0.01
  scene.add(gridHelper)
  
  // Custom axes (extended to 500 units)
  const axesMaterial = (color: number) => new THREE.LineBasicMaterial({ color })
  
  const xAxis = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-400, 0, 0), new THREE.Vector3(400, 0, 0)]),
    axesMaterial(0xff6666)
  )
  scene.add(xAxis)
  
  const yAxis = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -200, 0), new THREE.Vector3(0, 300, 0)]),
    axesMaterial(0x66ff66)
  )
  scene.add(yAxis)
  
  const zAxis = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -400), new THREE.Vector3(0, 0, 400)]),
    axesMaterial(0x6666ff)
  )
  scene.add(zAxis)

  // Add axis labels
  const makeLabel = (text: string, position: THREE.Vector3, color: string) => {
    const div = document.createElement('div')
    div.textContent = text
    div.style.color = color
    div.style.fontSize = '20px'
    div.style.fontWeight = 'bold'
    div.style.textShadow = '1px 1px 0px black'
    const label = new CSS2DObject(div)
    label.position.copy(position)
    scene.add(label)
  }
  
  makeLabel('X', new THREE.Vector3(420, 0, 0), '#ff8888')
  makeLabel('Y', new THREE.Vector3(0, 320, 0), '#88ff88')
  makeLabel('Z', new THREE.Vector3(0, 0, 420), '#8888ff')
  makeLabel('0', new THREE.Vector3(-0.3, -0.4, 0), '#aaaaaa')

  // Add coordinate planes (semi-transparent, extended)
  const planeMaterial = new THREE.MeshPhongMaterial({ color: 0x336699, side: THREE.DoubleSide, transparent: true, opacity: 0.05 })
  
  const xyPlane = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), planeMaterial)
  xyPlane.rotation.x = -Math.PI / 2
  xyPlane.position.y = 0
  scene.add(xyPlane)
  
  const xzPlane = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), planeMaterial)
  xzPlane.position.z = 0
  scene.add(xzPlane)
  
  const yzPlane = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), planeMaterial)
  yzPlane.rotation.y = Math.PI / 2
  yzPlane.position.x = 0
  scene.add(yzPlane)

  // Initial axis labels
  updateAxisLabels()

  // Animation loop
  const animate = () => {
    animationId = requestAnimationFrame(animate)
    controls.update()
    renderer.render(scene, camera)
    labelRenderer.render(scene, camera)
  }
  animate()

  // Handle resize
  window.addEventListener('resize', handleResize)
}

const handleResize = () => {
  if (!canvasContainer.value) return
  const width = canvasContainer.value.clientWidth
  const height = canvasContainer.value.clientHeight
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setSize(width, height)
  labelRenderer.setSize(width, height)
}

// Shape creation methods
const createSphere = () => {
  const geometry = new THREE.SphereGeometry(sphereParams.value.radius, 64, 64)
  const material = new THREE.MeshStandardMaterial({ color: 0x44aaff, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.85 })
  const sphere = new THREE.Mesh(geometry, material)
  sphere.position.set(sphereParams.value.center.x, sphereParams.value.center.y, sphereParams.value.center.z)
  sphere.castShadow = true
  sphere.receiveShadow = true
  scene.add(sphere)
  
  const div = document.createElement('div')
  div.textContent = sphereParams.value.label
  div.style.color = '#ffaa44'
  div.style.fontSize = '16px'
  div.style.fontWeight = 'bold'
  div.style.backgroundColor = 'rgba(0,0,0,0.6)'
  div.style.padding = '2px 6px'
  div.style.borderRadius = '12px'
  div.style.border = '1px solid #ffaa44'
  const label = new CSS2DObject(div)
  label.position.copy(sphere.position)
  scene.add(label)
  
  closeParamModal()
}

const createCube = () => {
  const geometry = new THREE.BoxGeometry(cubeParams.value.side, cubeParams.value.side, cubeParams.value.side)
  const material = new THREE.MeshStandardMaterial({ color: 0x66cc66, roughness: 0.2, metalness: 0.05, transparent: true, opacity: 0.85 })
  const cube = new THREE.Mesh(geometry, material)
  cube.position.set(cubeParams.value.center.x, cubeParams.value.center.y, cubeParams.value.center.z)
  cube.castShadow = true
  cube.receiveShadow = true
  scene.add(cube)
  closeParamModal()
}

const createCylinder = () => {
  const geometry = new THREE.CylinderGeometry(cylinderParams.value.radius, cylinderParams.value.radius, cylinderParams.value.height, 64)
  const material = new THREE.MeshStandardMaterial({ color: 0xcc8844, roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.85 })
  const cylinder = new THREE.Mesh(geometry, material)
  cylinder.position.set(cylinderParams.value.center.x, cylinderParams.value.center.y + cylinderParams.value.height / 2, cylinderParams.value.center.z)
  cylinder.castShadow = true
  cylinder.receiveShadow = true
  scene.add(cylinder)
  closeParamModal()
}

const createCone = () => {
  const geometry = new THREE.ConeGeometry(coneParams.value.radius, coneParams.value.height, 64)
  const material = new THREE.MeshStandardMaterial({ color: 0xcc6644, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.85 })
  const cone = new THREE.Mesh(geometry, material)
  cone.position.set(coneParams.value.center.x, coneParams.value.center.y + coneParams.value.height / 2, coneParams.value.center.z)
  cone.castShadow = true
  cone.receiveShadow = true
  scene.add(cone)
  closeParamModal()
}

const createPoint = () => {
  const geometry = new THREE.SphereGeometry(0.08, 16, 16)
  const material = new THREE.MeshStandardMaterial({ color: 0xff6666, emissive: 0x441111 })
  const point = new THREE.Mesh(geometry, material)
  point.position.set(pointParams.value.x, pointParams.value.y, pointParams.value.z)
  scene.add(point)
  
  const letter = String.fromCharCode(65 + scene.children.filter(c => c.userData?.isPointLabel).length)
  const div = document.createElement('div')
  div.textContent = letter
  div.style.color = '#ffaa66'
  div.style.fontSize = '14px'
  div.style.fontWeight = 'bold'
  div.style.backgroundColor = 'rgba(0,0,0,0.5)'
  div.style.padding = '1px 4px'
  div.style.borderRadius = '10px'
  const label = new CSS2DObject(div)
  label.userData = { isPointLabel: true }
  label.position.copy(point.position)
  scene.add(label)
  
  closeParamModal()
}

const handleLogin = () => {
  console.log('Login:', loginForm.value)
  showLoginModal.value = false
  loginForm.value = { email: '', password: '' }
}

// Lifecycle
onMounted(() => {
  initThreeJS()
})

onUnmounted(() => {
  if (animationId) cancelAnimationFrame(animationId)
  window.removeEventListener('resize', handleResize)
  if (renderer) renderer.dispose()
})
</script>

<style scoped>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

.vision-app {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif;
}

/* Header */
.header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 56px;
  background: rgba(26, 26, 46, 0.95);
  backdrop-filter: blur(10px);
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
  z-index: 100;
  border-bottom: 1px solid rgba(255,255,255,0.1);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.burger-menu {
  background: none;
  border: none;
  cursor: pointer;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.burger-menu span {
  width: 22px;
  height: 2px;
  background: white;
  border-radius: 2px;
}

.logo {
  color: white;
  font-size: 24px;
  font-weight: 600;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.login-btn {
  background: linear-gradient(135deg, #667eea, #764ba2);
  border: none;
  color: white;
  padding: 8px 16px;
  border-radius: 20px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  transition: transform 0.2s, opacity 0.2s;
}

.login-btn:hover {
  transform: scale(1.02);
  opacity: 0.9;
}

/* Sidebar */
.sidebar {
  position: fixed;
  top: 0;
  left: -280px;
  width: 280px;
  height: 100vh;
  background: rgba(30, 30, 50, 0.98);
  backdrop-filter: blur(10px);
  z-index: 200;
  transition: left 0.3s ease;
  border-right: 1px solid rgba(255,255,255,0.1);
}

.sidebar.open {
  left: 0;
}

.sidebar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px;
  border-bottom: 1px solid rgba(255,255,255,0.1);
  color: white;
}

.close-btn {
  background: none;
  border: none;
  color: white;
  font-size: 28px;
  cursor: pointer;
}

.sidebar-menu {
  padding: 20px;
}

.menu-section {
  margin-bottom: 24px;
}

.menu-section h4 {
  color: rgba(255,255,255,0.7);
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 1px;
  margin-bottom: 12px;
}

.menu-section ul {
  list-style: none;
}

.menu-section li {
  padding: 10px 12px;
  color: white;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 12px;
  border-radius: 8px;
  transition: background 0.2s;
}

.menu-section li:hover {
  background: rgba(255,255,255,0.1);
}

/* Toolbar */
.toolbar {
  position: fixed;
  left: 16px;
  top: 50%;
  transform: translateY(-50%);
  background: rgba(30, 30, 50, 0.95);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  padding: 12px 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 90;
  border: 1px solid rgba(255,255,255,0.1);
}

.tool-btn {
  width: 48px;
  height: 48px;
  background: rgba(255,255,255,0.05);
  border: none;
  border-radius: 10px;
  color: white;
  cursor: pointer;
  font-size: 24px;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tool-btn:hover {
  background: rgba(255,255,255,0.15);
  transform: scale(1.05);
}

.tool-btn.active {
  background: linear-gradient(135deg, #667eea, #764ba2);
}

.tool-icon {
  font-size: 22px;
}

/* Camera Controls (Bottom Right) */
.camera-controls {
  position: fixed;
  bottom: 20px;
  right: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  z-index: 90;
}

.cam-btn {
  width: 44px;
  height: 44px;
  background: rgba(30, 30, 50, 0.95);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255,255,255,0.2);
  border-radius: 50%;
  color: white;
  font-size: 20px;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.cam-btn:hover {
  background: rgba(255,255,255,0.2);
  transform: scale(1.05);
}

.cam-btn.active {
  background: linear-gradient(135deg, #667eea, #764ba2);
  animation: pulse 1s ease-in-out;
}

@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.1); }
}

/* Canvas */
.canvas-container {
  width: 100%;
  height: 100%;
  background: #1a1a2e;
}

/* Modal */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 300;
}

.modal-content {
  background: rgba(30, 30, 50, 0.98);
  backdrop-filter: blur(10px);
  border-radius: 16px;
  width: 400px;
  max-width: 90vw;
  border: 1px solid rgba(255,255,255,0.2);
  box-shadow: 0 20px 40px rgba(0,0,0,0.3);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255,255,255,0.1);
  color: white;
}

.modal-close {
  background: none;
  border: none;
  color: white;
  font-size: 24px;
  cursor: pointer;
}

.modal-body {
  padding: 20px;
}

.param-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: white;
}

.form-group label {
  font-size: 13px;
  color: rgba(255,255,255,0.7);
}

.form-group input {
  background: rgba(0,0,0,0.3);
  border: 1px solid rgba(255,255,255,0.2);
  border-radius: 8px;
  padding: 10px 12px;
  color: white;
  font-size: 14px;
}

.form-group input:focus {
  outline: none;
  border-color: #667eea;
}

.coord-inputs {
  display: flex;
  gap: 8px;
}

.coord-inputs input {
  flex: 1;
}

.create-btn {
  background: linear-gradient(135deg, #667eea, #764ba2);
  border: none;
  color: white;
  padding: 12px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  margin-top: 8px;
  transition: transform 0.2s;
}

.create-btn:hover {
  transform: scale(1.02);
}

.login-modal {
  width: 360px;
}

@media (max-width: 768px) {
  .toolbar {
    left: 8px;
    padding: 8px 4px;
  }
  .tool-btn {
    width: 40px;
    height: 40px;
    font-size: 20px;
  }
  .modal-content {
    width: 320px;
  }
  .camera-controls {
    bottom: 12px;
    right: 12px;
  }
  .cam-btn {
    width: 38px;
    height: 38px;
    font-size: 18px;
  }
}
</style>