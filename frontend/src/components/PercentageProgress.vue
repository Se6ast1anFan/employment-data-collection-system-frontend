<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ label: string; value: number | null }>()
const text = computed(() => props.value === null ? '—%' :
  props.value.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + '%')
</script>

<template>
  <div class="percentage-progress" role="progressbar" :aria-label="label"
    :aria-valuenow="value ?? undefined" :aria-valuetext="value === null ? '暂无采样' : text"
    :class="{ 'percentage-progress-unavailable': value === null }">
    <span class="percentage-progress-fill" :style="{ width: (value ?? 0) + '%' }" />
    <span class="percentage-progress-text">{{ text }}</span>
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
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--canvas);
}
.percentage-progress-fill { position: absolute; inset: 0 auto 0 0; background: var(--accent); }
.percentage-progress-text {
  position: relative;
  border-radius: 3px;
  padding-inline: 5px;
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
  font-weight: 700;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.percentage-progress-unavailable .percentage-progress-text { color: var(--muted); }
</style>
