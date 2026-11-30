<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CitiesAnalysis } from '@/types/week6'
import { percentText } from '@/utils/week6'

const props = defineProps<{ data: CitiesAnalysis }>()
const colors = ['#176781', '#4f46e5', '#0d9488', '#d97706', '#e11d48', '#7c3aed', '#0891b2', '#65a30d']
const radius = 40.5
const hoveredCity = ref<string>()
const focusedCity = ref<string>()
const activeCity = computed(() => hoveredCity.value ?? focusedCity.value)

function hoverSlice(event: PointerEvent, cityId: string) {
  if (event.pointerType !== 'touch') hoveredCity.value = cityId
}

function point(turn: number) {
  const angle = turn * 2 * Math.PI - Math.PI / 2
  return `${50 + radius * Math.cos(angle)} ${50 + radius * Math.sin(angle)}`
}

function slicePath(start: number, end: number) {
  // 两段弧也能表示只有一座城市时的完整环形。
  const arc = `A ${radius} ${radius} 0 0 1`
  return `M ${point(start)} ${arc} ${point((start + end) / 2)} ${arc} ${point(end)}`
}

const entries = computed(() => {
  let position = 0
  return props.data.cities.map((city, index) => {
    const start = position
    position = Math.min(1, position + city.enterpriseCount / (props.data.totalEnterpriseCount || 1))
    return { city, color: colors[index % colors.length], path: position > start ? slicePath(start, position) : '' }
  })
})
const slices = computed(() => entries.value.filter(item => item.path))
const paintedSlices = computed(() => {
  const active = slices.value.find(item => item.city.cityOrgId === activeCity.value)
  return active ? [...slices.value.filter(item => item !== active), active] : slices.value
})

watch(() => props.data, ({ cities }) => {
  hoveredCity.value = undefined
  if (!cities.some(city => city.cityOrgId === focusedCity.value)) focusedCity.value = undefined
})
</script>

<template>
  <figure v-if="!data.empty && data.totalEnterpriseCount > 0" class="pie-figure">
    <figcaption><strong>各市企业数量占比</strong><span>分母 {{ data.totalEnterpriseCount }} 家</span></figcaption>
    <div class="pie-layout">
      <div class="pie" role="img" aria-label="各市企业数量占比饼图，明细见同页表格">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path v-for="item in paintedSlices" :key="item.city.cityOrgId" class="pie-slice"
            :class="{ 'is-active': activeCity === item.city.cityOrgId }" :d="item.path" :stroke="item.color" />
          <path v-for="item in slices" :key="'hit-' + item.city.cityOrgId" class="pie-hit" :d="item.path" stroke="transparent"
            @pointerenter="hoverSlice($event, item.city.cityOrgId)"
            @pointerleave="hoveredCity = undefined" />
        </svg>
        <span class="pie-center" aria-hidden="true"><strong>{{ data.totalEnterpriseCount }}</strong><small>家企业</small></span>
      </div>
      <ul aria-label="城市图例">
        <li v-for="{ city, color } in entries" :key="city.cityOrgId" tabindex="0"
          :class="{ 'is-active': activeCity === city.cityOrgId }" @focus="focusedCity = city.cityOrgId" @blur="focusedCity = undefined">
          <span class="pie-key" :style="{ background: color }" aria-hidden="true" />
          <span class="pie-text">{{ city.cityName }}：{{ city.enterpriseCount }} 家 · {{ percentText(city.sharePercent) }}</span>
          <span class="pie-bar" aria-hidden="true"><i :style="{ width: city.sharePercent + '%', background: color }" /></span>
        </li>
      </ul>
    </div>
  </figure>
</template>

<style scoped>
.pie-figure {
  margin: 18px 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: linear-gradient(180deg, #fbfcff, #f7f9ff);
  box-shadow: 0 1px 2px rgb(15 23 42 / 3%);
}
.pie-figure figcaption {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--line);
  background: linear-gradient(180deg, rgb(255 255 255 / 85%), transparent);
}
.pie-figure figcaption strong { display: inline-flex; align-items: center; gap: 9px; font-size: 15px; font-weight: 700; }
.pie-figure figcaption strong::before {
  content: '';
  width: 4px;
  height: 18px;
  border-radius: 99px;
  background: var(--grad-brand);
}
.pie-figure figcaption span { color: var(--muted); font-size: 13px; }
.pie-layout { display: flex; align-items: center; gap: 28px; flex-wrap: wrap; padding: 22px; background: linear-gradient(180deg, #fff, #fbfcff); }
.pie {
  position: relative;
  flex: none;
  width: min(100%, 196px);
  aspect-ratio: 1;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 55%), 0 20px 40px -22px rgb(15 23 42 / 42%);
}
.pie::before {
  content: '';
  position: absolute;
  inset: 19%;
  border-radius: 50%;
  background: #fff;
  box-shadow: inset 0 0 0 1px var(--line), 0 2px 8px rgb(15 23 42 / 4%);
}
.pie svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.pie-slice, .pie-hit { fill: none; stroke-width: 19; }
.pie-slice { pointer-events: none; transition: transform 150ms ease-out; }
.pie-slice.is-active { transform: translateY(-2px); filter: drop-shadow(0 2px 2px rgb(15 23 42 / 26%)); }
.pie-hit { pointer-events: stroke; }
.pie-center {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-content: center;
  justify-items: center;
  line-height: 1.1;
  text-align: center;
  pointer-events: none;
}
.pie-center strong { color: var(--ink); font-size: 26px; font-weight: 800; letter-spacing: -0.03em; }
.pie-center small { margin-top: 2px; color: var(--faint); font-size: 11px; font-weight: 600; }
.pie-layout ul {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr));
  flex: 1 1 220px;
  gap: 8px 12px;
  list-style: none;
  padding: 0;
  margin: 0;
}
.pie-layout li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 5px 8px;
  padding: 9px 11px;
  border: 1px solid #e8edf6;
  border-radius: 12px;
  background: #f8fafd;
  color: #33425c;
  font-size: 12.5px;
  transition: transform 150ms ease-out, box-shadow 150ms ease-out;
}
.pie-layout li.is-active { transform: translateY(-4px); border-color: var(--line); box-shadow: 0 6px 14px rgb(15 23 42 / 12%); }
.pie-layout li:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.pie-key { display: inline-block; width: 9px; height: 9px; border-radius: 3px; }
.pie-text { overflow-wrap: anywhere; }
.pie-bar { grid-column: 1 / -1; display: block; height: 4px; overflow: hidden; border-radius: 99px; background: #e9eef6; }
.pie-bar i { display: block; height: 100%; border-radius: inherit; }
@media (prefers-reduced-motion: reduce) {
  .pie-slice, .pie-layout li { transition: none; }
  .pie-slice.is-active, .pie-layout li.is-active { transform: none; }
}
</style>
