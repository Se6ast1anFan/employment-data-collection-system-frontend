<script setup lang="ts">
import { computed } from 'vue'
import ProgressBar from 'primevue/progressbar'

const props = defineProps<{ label: string; value: number | null }>()
const text = computed(() => props.value === null ? '—%' :
  props.value.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + '%')
</script>

<template>
  <div class="percentage-progress" role="progressbar" :aria-label="label"
    :aria-valuenow="value ?? undefined" :aria-valuetext="value === null ? '暂无采样' : text">
    <ProgressBar unstyled :value="value ?? 0" :show-value="false" aria-hidden="true"
      :pt="{ root: { class: 'percentage-progress-track', role: 'presentation' }, value: { class: 'percentage-progress-fill' } }" />
    <span class="percentage-progress-text" aria-hidden="true">{{ text }}</span>
  </div>
</template>

<style scoped>
.percentage-progress {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 84px;
  height: 24px;
  overflow: hidden;
  border-radius: 999px;
  background: repeating-linear-gradient(135deg, #676d79 0 5px, #767d89 5px 10px);
}
.percentage-progress :deep(.percentage-progress-track) { position: absolute; inset: 0; }
.percentage-progress :deep(.percentage-progress-fill) { height: 100%; background: var(--accent); }
.percentage-progress-text {
  position: relative;
  color: #fff;
  text-shadow: 0 1px 2px #18243a;
  font-size: 12px;
  font-weight: 700;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
</style>
