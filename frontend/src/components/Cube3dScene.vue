<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, DirectionalLight, EdgesGeometry, Group, InstancedMesh,
  LineBasicMaterial, LineSegments, Matrix4, MeshLambertMaterial, PerspectiveCamera, Raycaster,
  Scene, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { CubeCell, Member } from '@/types/cube3d'

export interface VisualCell {
  cell: CubeCell
  index: [number, number, number]
  color: string
  label: string
}
const props = defineProps<{
  cells: VisualCell[]
  members: [Member[], Member[], Member[]]
  axes: [string, string, string]
  selected: CubeCell | undefined
}>()
const emit = defineEmits<{ select: [cell: CubeCell] }>()
const host = ref<HTMLElement>()
const unavailable = ref(false)
const hover = ref<VisualCell>()
let renderer: WebGLRenderer | undefined
let labels: CSS2DRenderer | undefined
let controls: OrbitControls | undefined
let observer: ResizeObserver | undefined
let mesh: InstancedMesh | undefined
let down: Vector2 | undefined
const scene = new Scene()
const group = new Group()
const camera = new PerspectiveCamera(40, 1, .1, 100)
const ray = new Raycaster()
const geometry = new BoxGeometry(1, 1, 1)
const material = new MeshLambertMaterial()
const outlineGeometry = new EdgesGeometry(geometry)
const selected = new LineSegments(outlineGeometry, new LineBasicMaterial({ color: '#122f42', depthTest: false }))
const hovered = new LineSegments(outlineGeometry, new LineBasicMaterial({ color: '#ffffff', depthTest: false }))
selected.renderOrder = 3
hovered.renderOrder = 2
const guideMaterial = new LineBasicMaterial({ color: '#7894a5' })
let guide: LineSegments | undefined

function render() {
  if (unavailable.value) return
  renderer?.render(scene, camera)
  labels?.render(scene, camera)
}

function resetView() {
  camera.position.set(10, 8, 13).multiplyScalar(Math.max(1, 0.94 / camera.aspect))
  controls?.target.set(0, 0, 0)
  controls?.update()
  render()
}
defineExpose({ resetView })

function resize() {
  if (!host.value || !renderer || !labels) return
  const { clientWidth: width, clientHeight: height } = host.value
  if (!width || !height) return
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setSize(width, height)
  labels.setSize(width, height)
  render()
}

const span = 6
function position(index: number, axis: number) {
  const coordinate = (index + .5) * span / Math.max(1, props.members[axis].length) - span / 2
  return axis === 2 ? -coordinate : coordinate
}

const cellSize = () => span / Math.max(2, ...props.members.map(axis => axis.length)) * .72

function mark(object: LineSegments, cell?: VisualCell) {
  object.visible = !!cell
  if (!cell) return
  object.position.set(...cell.index.map(position) as [number, number, number])
  object.scale.setScalar(cellSize() * 1.08)
}

function refreshSelection() {
  mark(selected, props.cells.find(item => item.cell === props.selected))
  render()
}

function addLabel(label: string, point: Vector3, title = false) {
  const element = document.createElement('span')
  element.className = title ? 'cube3d-axis-title' : 'cube3d-tick'
  element.textContent = label
  const item = new CSS2DObject(element)
  item.position.copy(point)
  group.add(item)
}

function rebuild() {
  if (!renderer) return
  mesh?.dispose()
  guide?.geometry.dispose()
  group.clear()
  hover.value = undefined
  mark(hovered)
  mesh = new InstancedMesh(geometry, material, props.cells.length)
  const scale = cellSize()
  const matrix = new Matrix4().makeScale(scale, scale, scale)
  props.cells.forEach(({ index, color }, id) => {
    matrix.setPosition(...index.map(position) as [number, number, number])
    mesh!.setMatrixAt(id, matrix)
    mesh!.setColorAt(id, new Color(color))
  })
  group.add(mesh)
  const half = span / 2
  const guides: Vector3[] = []
  props.members.forEach((axis, dimension) => {
    const origin = new Vector3(dimension === 2 ? half : -half, -half, half)
    const end = origin.clone().setComponent(dimension, dimension === 2 ? -half : half)
    const offsetAxis = dimension === 0 ? 2 : 0
    const outside = dimension === 1 ? -.32 : .32
    guides.push(origin.clone(), end.clone())
    addLabel(props.axes[dimension], end.clone().setComponent(offsetAxis, end.getComponent(offsetAxis) + outside * 2), true)
    const stride = Math.max(1, Math.ceil(axis.length / 8))
    axis.forEach((member, index) => {
      const tick = origin.clone().setComponent(dimension, position(index, dimension))
      const outer = tick.clone().setComponent(offsetAxis, tick.getComponent(offsetAxis) + outside)
      guides.push(tick, outer)
      if (index % stride === 0 || index === axis.length - 1) addLabel(member.label, outer)
    })
  })
  guide = new LineSegments(new BufferGeometry().setFromPoints(guides), guideMaterial)
  group.add(guide)
  refreshSelection()
}

function hit(event: PointerEvent) {
  if (!mesh || !renderer) return
  const bounds = renderer.domElement.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  ray.setFromCamera(new Vector2(
    (event.clientX - bounds.left) / bounds.width * 2 - 1,
    1 - (event.clientY - bounds.top) / bounds.height * 2,
  ), camera)
  const id = ray.intersectObject(mesh)[0]?.instanceId
  return id === undefined ? undefined : props.cells[id]
}

function hoverCell(event?: PointerEvent) {
  const item = !down && event ? hit(event) : undefined
  if (hover.value?.cell === item?.cell) return
  hover.value = item
  mark(hovered, item)
  render()
}

function pointerDown(event: PointerEvent) {
  down = event.button === 0 ? new Vector2(event.clientX, event.clientY) : undefined
  hoverCell()
}

function pointerUp(event: PointerEvent) {
  const click = down && down.distanceTo(new Vector2(event.clientX, event.clientY)) < 5
  down = undefined
  hoverCell(event)
  if (click && hover.value) emit('select', hover.value.cell)
}

function contextLost(event: Event) {
  event.preventDefault()
  unavailable.value = true
}
function contextRestored() {
  unavailable.value = false
  resize()
}

onMounted(() => {
  try { renderer = new WebGLRenderer({ antialias: true, alpha: true }) }
  catch { unavailable.value = true; return }
  const element = host.value!
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.domElement.setAttribute('aria-label', '三维数据立方体')
  element.append(renderer.domElement)
  labels = new CSS2DRenderer()
  labels.domElement.style.cssText = 'position:absolute;inset:0;pointer-events:none'
  element.append(labels.domElement)
  controls = new OrbitControls(camera, renderer.domElement)
  controls.minDistance = 4
  controls.maxDistance = 65
  controls.addEventListener('change', render)
  renderer.domElement.addEventListener('webglcontextlost', contextLost)
  renderer.domElement.addEventListener('webglcontextrestored', contextRestored)
  const light = new DirectionalLight('#ffffff', 1.6)
  light.position.set(6, 9, 4)
  scene.add(group, selected, hovered, new AmbientLight('#ffffff', 1.55), light)
  mark(hovered)
  observer = new ResizeObserver(resize)
  observer.observe(element)
  resize()
  resetView()
  rebuild()
})

watch(() => [props.cells, props.members, props.axes], rebuild)
watch(() => props.selected, refreshSelection)

onBeforeUnmount(() => {
  observer?.disconnect()
  controls?.removeEventListener('change', render)
  controls?.dispose()
  group.clear()
  mesh?.dispose()
  geometry.dispose()
  material.dispose()
  guide?.geometry.dispose()
  guideMaterial.dispose()
  outlineGeometry.dispose()
  selected.material.dispose()
  hovered.material.dispose()
  renderer?.domElement.removeEventListener('webglcontextlost', contextLost)
  renderer?.domElement.removeEventListener('webglcontextrestored', contextRestored)
  renderer?.dispose()
  renderer?.forceContextLoss()
  renderer?.domElement.remove()
  labels?.domElement.remove()
})
</script>

<template>
  <div class="cube-scene">
    <div ref="host" class="cube-canvas" :class="{ 'cube-canvas-unavailable': unavailable }"
      @pointerdown="pointerDown" @pointerup="pointerUp" @pointermove="hoverCell"
      @pointerleave="down = undefined; hoverCell()" @pointercancel="down = undefined; hoverCell()" />
    <p v-if="unavailable" class="cube-message">当前浏览器无法使用 WebGL，请通过下方单元格列表查看数据。</p>
    <output v-else-if="hover" class="cube-hover">{{ hover.label }}</output>
  </div>
</template>

<style scoped>
.cube-scene { position: relative; min-width: 0; background: var(--canvas); border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
.cube-canvas { position: relative; height: clamp(350px, 46vw, 530px); overflow: hidden; cursor: grab; }
.cube-canvas-unavailable { height: 84px; cursor: default; }
.cube-canvas:active { cursor: grabbing; }
.cube-canvas :deep(canvas) { display: block; }
.cube-canvas :deep(.cube3d-tick), .cube-canvas :deep(.cube3d-axis-title) {
  color: var(--ink); background: var(--surface); padding: 1px 4px; border-radius: 3px; font-size: 10px; white-space: nowrap;
}
.cube-canvas :deep(.cube3d-axis-title) { background: var(--accent-soft); font-weight: 700; font-size: 12px; }
.cube-message, .cube-hover {
  position: absolute; inset: auto 12px 12px; margin: 0; color: var(--ink); background: var(--surface); padding: 8px 10px;
  border: 1px solid var(--line); border-radius: 4px; font-size: 13px; pointer-events: none;
}
</style>
