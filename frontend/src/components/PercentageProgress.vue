<script setup lang="ts">
import { computed } from 'vue'
import ProgressBar from 'primevue/progressbar'

const props = defineProps<{ label: string; value: number | null }>()
const text = computed(() => props.value === null ? '—%' :
  props.value.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + '%')
const tone = computed(() => {
  if (props.value === null) return 'empty'
  if (props.value >= 100) return 'complete'
  if (props.value >= 60) return 'good'
  if (props.value >= 30) return 'medium'
  return 'low'
})
</script>

<template>
  <div class="percentage-progress" :class="'percentage-progress--' + tone" role="progressbar" :aria-label="label"
    :aria-valuenow="value ?? undefined" :aria-valuetext="value === null ? '暂无采样' : text">
    <ProgressBar unstyled :value="value ?? 0" :show-value="false" aria-hidden="true"
      :pt="{ root: { class: 'percentage-progress-track', role: 'presentation' }, value: { class: 'percentage-progress-fill' } }" />
    <span class="percentage-progress-text" aria-hidden="true">{{ text }}</span>
  </div>
</template>

<style scoped>
.percentage-progress {
  --progress-fill: linear-gradient(90deg, #818cf8, #4f46e5 70%, #6366f1);
  --progress-text: #4338ca;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  min-width: 96px;
  height: 26px;
  padding-inline: 3px;
  overflow: hidden;
  border-radius: 999px;
  background: linear-gradient(180deg, #e9eef7, #dfe6f1);
  box-shadow: inset 0 1px 2px rgb(15 23 42 / 9%);
}
.percentage-progress--complete { --progress-fill: linear-gradient(90deg, #34d399, #10b981 60%, #0d9488); --progress-text: #0b6b4f; }
.percentage-progress--medium { --progress-fill: linear-gradient(90deg, #fbbf24, #f59e0b 60%, #f97316); --progress-text: #8a4b0f; }
.percentage-progress--low { --progress-fill: linear-gradient(90deg, #fb7185, #f43f5e 60%, #e11d48); --progress-text: #9f1239; }
.percentage-progress--empty {
  --progress-fill: transparent;
  --progress-text: #8b9ab1;
  background: repeating-linear-gradient(135deg, #eef2f8 0 6px, #e4eaf4 6px 12px);
}
.percentage-progress :deep(.percentage-progress-track) { position: absolute; inset: 0; }
.percentage-progress :deep(.percentage-progress-fill) {
  position: relative;
  height: 100%;
  border-radius: 999px;
  background: var(--progress-fill);
  transition: width 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}
.percentage-progress :deep(.percentage-progress-fill)::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(180deg, rgb(255 255 255 / 34%), transparent 65%);
}
.percentage-progress-text {
  position: relative;
  z-index: 1;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgb(255 255 255 / 88%);
  color: var(--progress-text);
  font-size: 11.5px;
  font-weight: 750;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
  box-shadow: 0 1px 2px rgb(15 23 42 / 14%);
  backdrop-filter: blur(2px);
}
</style>
