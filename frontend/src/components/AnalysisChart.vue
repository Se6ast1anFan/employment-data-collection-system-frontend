<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { chartGeometry, type ChartPoint } from '@/utils/chart'

let chartSequence = 0

const props = defineProps<{ points: ChartPoint[]; unit: string; title: string; mode: 'line' | 'bar' }>()
const viewport = ref<HTMLDivElement>()
const availableWidth = ref(0)
const areaId = `chart-area-${++chartSequence}`
let resize: ResizeObserver | undefined
const geometry = computed(() => chartGeometry(props.points, availableWidth.value, props.unit === '%'))
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })
const fmt = (value: number) => number.format(value)
const showMissing = computed(() => props.points.some(point => point.value === null))
const hasValues = computed(() => props.points.some(point => point.value !== null))
const lineSegments = computed(() => geometry.value.segments.filter(segment => segment.length >= 2))
const barWidth = computed(() => Math.min(56, geometry.value.slot * 0.38))
const palette = { accent: '#176781', danger: '#a13837', surface: '#ffffff', line: '#d5e1e7', muted: '#50677a' } as const
const themeColor = (name: keyof typeof palette) => `var(--${name}, ${palette[name]})`

function labelLines(label: string) {
  const length = Math.max(5, Math.min(24, Math.floor((geometry.value.slot - 12) / 12)))
  const chars = [...label]
  const lines = Array.from({ length: Math.min(3, Math.ceil(chars.length / length)) }, (_, index) => chars.slice(index * length, (index + 1) * length).join('').trim())
  if (chars.length > 3 * length) lines[2] = `${lines[2]!.slice(0, -1)}…`
  return lines
}

function areaPath(segment: { x: number; y: number }[]) {
  const first = segment[0]!
  const last = segment[segment.length - 1]!
  return `M ${first.x} ${geometry.value.zero} L ${segment.map(point => `${point.x} ${point.y}`).join(' L ')} L ${last.x} ${geometry.value.zero} Z`
}

onMounted(() => {
  if (!viewport.value || typeof ResizeObserver === 'undefined') return
  availableWidth.value = viewport.value.clientWidth
  resize = new ResizeObserver(([entry]) => { if (entry) availableWidth.value = Math.floor(entry.contentRect.width) })
  resize.observe(viewport.value)
})
onUnmounted(() => resize?.disconnect())
</script>

<template>
  <figure class="chart-figure">
    <figcaption><strong>{{ title }}</strong><span class="chart-unit">单位 {{ unit }}</span></figcaption>
    <div ref="viewport" class="chart-scroll" role="region" aria-label="图表绘图区，可横向滚动" tabindex="0">
      <svg :viewBox="`0 0 ${geometry.width} ${geometry.height}`" :width="geometry.width" :height="geometry.height" role="img" :aria-label="`${title}，单位${unit}`">
        <defs>
          <linearGradient :id="areaId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#176781" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#176781" stop-opacity="0" />
          </linearGradient>
        </defs>
        <g v-for="tick in geometry.ticks" :key="tick">
          <line v-if="tick !== 0" :x1="geometry.left" :x2="geometry.width - geometry.right" :y1="geometry.y(tick)" :y2="geometry.y(tick)"
            :stroke="palette.line" :style="{ stroke: themeColor('line') }" stroke-dasharray="2 5" />
          <text :x="geometry.left - 9" :y="geometry.y(tick) + 4" text-anchor="end" class="chart-axis-label">{{ fmt(tick) }}</text>
        </g>
        <line :x1="geometry.left" :x2="geometry.width - geometry.right" :y1="geometry.zero" :y2="geometry.zero"
          :stroke="palette.muted" :style="{ stroke: themeColor('muted') }" class="chart-zero" />
        <template v-if="mode === 'line'">
          <path v-for="(segment, index) in lineSegments" :key="'area-' + index" :d="areaPath(segment)"
            :fill="`url(#${areaId})`" stroke="none" class="chart-area" />
          <polyline v-for="(segment, index) in lineSegments" :key="index" :points="segment.map(point => `${point.x},${point.y}`).join(' ')"
            class="chart-line" fill="none" :stroke="palette.accent" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"
            :style="{ fill: 'none', stroke: themeColor('accent') }" />
        </template>
        <g v-for="(point, index) in points" :key="index">
          <template v-if="point.value !== null">
            <rect v-if="mode === 'bar'" :x="geometry.x(index) - barWidth / 2" :y="Math.min(geometry.zero, geometry.y(point.value))"
              :width="barWidth" :height="Math.max(1, Math.abs(geometry.zero - geometry.y(point.value)))" rx="6"
              class="chart-bar" :fill="point.value < 0 ? palette.danger : palette.accent" :style="{ fill: themeColor(point.value < 0 ? 'danger' : 'accent') }">
              <title>{{ point.label }}：{{ fmt(point.value) }}{{ unit }}</title>
            </rect>
            <circle v-else :cx="geometry.x(index)" :cy="geometry.y(point.value)" r="5" :fill="palette.accent" :stroke="palette.surface"
              stroke-width="1.5" class="chart-dot" :style="{ fill: themeColor('accent'), stroke: themeColor('surface') }"><title>{{ point.label }}：{{ fmt(point.value) }}{{ unit }}</title></circle>
            <text :x="geometry.x(index)" :y="geometry.y(point.value) + (point.value < 0 ? 16 : -10)" text-anchor="middle" class="chart-value">{{ fmt(point.value) }}{{ unit === '%' ? '%' : '' }}</text>
          </template>
          <text v-else :x="geometry.x(index)" :y="geometry.bottom - 12" text-anchor="middle" class="chart-axis-label">—<title>{{ point.label }}：无可用数值</title></text>
          <text :x="geometry.x(index)" :y="geometry.bottom + 34" text-anchor="middle" class="chart-axis-label">
            <title>{{ point.label }}</title>
            <tspan v-for="(line, lineIndex) in labelLines(point.label)" :key="lineIndex" :x="geometry.x(index)" :dy="lineIndex ? 14 : 0">{{ line }}</tspan>
          </text>
        </g>
      </svg>
    </div>
    <ul v-if="points.length <= 2" class="chart-legend" aria-label="比较对象">
      <li v-for="(point, index) in points" :key="index"><span aria-hidden="true" :class="{ 'legend-empty': point.value === null, 'legend-negative': mode === 'bar' && point.value !== null && point.value < 0 }" />{{ point.label }}</li>
    </ul>
    <p v-if="showMissing || (mode === 'line' && !lineSegments.length && hasValues)" class="chart-note">
      <span v-if="showMissing">「—」表示无样本<span v-if="unit === '%'">或建档岗位合计为零</span>。</span>
      <span v-if="mode === 'line' && !lineSegments.length && hasValues">没有相邻的有效数据，只显示数据点。</span>
      <span v-else-if="mode === 'line' && showMissing && lineSegments.length">缺失处不连线。</span>
    </p>
  </figure>
</template>

<style scoped>
.chart-figure {
  margin: 18px 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: linear-gradient(180deg, #fbfcff, #f7f9ff);
  box-shadow: 0 1px 2px rgb(15 23 42 / 3%);
}
.chart-figure figcaption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--line);
  background: linear-gradient(180deg, rgb(255 255 255 / 85%), transparent);
}
.chart-figure figcaption strong { display: inline-flex; align-items: center; gap: 9px; font-size: 15px; font-weight: 700; }
.chart-figure figcaption strong::before {
  content: '';
  width: 4px;
  height: 18px;
  border-radius: 99px;
  background: var(--grad-brand);
}
.chart-unit {
  padding: 3px 10px;
  border-radius: 999px;
  background: #eef2ff;
  color: #4338ca;
  font-size: 11.5px;
  font-weight: 650;
  box-shadow: inset 0 0 0 1px #e0e6ff;
}
.chart-scroll { overflow-x: auto; background: linear-gradient(180deg, #fff, #fbfcff); }
.chart-scroll:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
svg { display: block; max-width: none; font-family: inherit; font-variant-numeric: tabular-nums; }
text { font-size: 12px; fill: var(--ink); }
.chart-axis-label { fill: var(--muted); font-size: 11px; }
.chart-value { font-weight: 700; font-size: 11px; paint-order: stroke; stroke: #fff; stroke-width: 3px; stroke-linejoin: round; }
.chart-line { filter: drop-shadow(0 4px 6px rgb(23 103 129 / 22%)); }
.chart-area { opacity: 0.9; }
.chart-dot { filter: drop-shadow(0 2px 4px rgb(23 103 129 / 35%)); }
.chart-bar { transition: opacity 0.16s ease; }
.chart-bar:hover { opacity: 0.86; }
.chart-zero { stroke-width: 1.25; }
.chart-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  list-style: none;
  padding: 10px 14px;
  margin: 0;
  border-top: 1px solid var(--line);
}
.chart-legend li {
  display: flex;
  align-items: baseline;
  gap: 7px;
  padding: 3px 11px;
  border: 1px solid #e8edf6;
  border-radius: 999px;
  background: #f5f8fd;
  color: #33425c;
  font-size: 12.5px;
  overflow-wrap: anywhere;
}
.chart-legend li span { flex: none; width: 8px; height: 8px; border-radius: 3px; background: var(--accent, #176781); }
.chart-legend li .legend-negative { background: var(--danger, #a13837); }
.chart-legend li .legend-empty { background: transparent; border: 1px solid var(--muted); }
.chart-note { margin: 0; padding: 6px 18px 12px; color: var(--muted); font-size: 12.5px; }
</style>
