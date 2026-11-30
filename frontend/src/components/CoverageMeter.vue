<script setup lang="ts">
import { computed } from 'vue'
import PercentageProgress from '@/components/PercentageProgress.vue'
import type { Coverage } from '@/types/midterm'

const props = defineProps<{ counts?: Partial<Coverage> }>()
const data = computed(() => {
  const counts = props.counts
  if (!counts) return undefined
  const { eligibleEnterpriseCount: eligible, realSubmittedCount: real, proxyCount: proxy, notCoveredCount: uncovered,
    pendingCount: pending, returnedCount: returned } = counts
  if ([eligible, real, proxy, uncovered, pending, returned].some(value => !Number.isSafeInteger(value) || value! < 0)) return undefined
  if (real! + proxy! + uncovered! !== eligible) return undefined
  return { eligible: eligible!, real: real!, proxy: proxy!, uncovered: uncovered!, pending: pending!, returned: returned! }
})
const shares = computed(() => {
  const counts = data.value
  if (!counts?.eligible) return undefined
  return {
    real: counts.real / counts.eligible * 100,
    proxy: counts.proxy / counts.eligible * 100,
    uncovered: counts.uncovered / counts.eligible * 100,
  }
})
</script>

<template>
  <div v-if="data" class="coverage-meter">
    <template v-if="data.eligible">
      <strong>真实已报 {{ data.real }} / {{ data.eligible }}</strong>
      <PercentageProgress class="coverage-progress" :value="data.real / data.eligible * 100"
        :label="`真实已报 ${data.real} 家，应报 ${data.eligible} 家`" />
      <div v-if="shares" class="coverage-split" aria-hidden="true">
        <span class="coverage-seg coverage-seg--real" :style="{ width: shares.real + '%' }" />
        <span class="coverage-seg coverage-seg--proxy" :style="{ width: shares.proxy + '%' }" />
        <span class="coverage-seg coverage-seg--uncovered" :style="{ width: shares.uncovered + '%' }" />
      </div>
      <div class="coverage-counts">
        <span class="coverage-key coverage-key--proxy">代填 {{ data.proxy }} / {{ data.eligible }}</span>
        <span class="coverage-key coverage-key--uncovered">尚未覆盖 {{ data.uncovered }} / {{ data.eligible }}</span>
      </div>
      <p v-if="data.pending || data.returned" class="muted">待处理 {{ data.pending }} 家，已退回 {{ data.returned }} 家</p>
    </template>
    <span v-else class="muted">暂无应报企业</span>
  </div>
  <span v-else class="muted">暂未取得本期覆盖数据</span>
</template>

<style scoped>
.coverage-meter { min-width: 0; padding-block: 4px; }
.coverage-meter > strong { color: var(--ink-2); font-size: 13px; font-weight: 650; }
.coverage-progress { margin: 7px 0 6px; }
.coverage-split {
  display: flex;
  height: 6px;
  margin: 2px 0 8px;
  overflow: hidden;
  border-radius: 999px;
  background: #eef2f8;
  box-shadow: inset 0 1px 1px rgb(15 23 42 / 5%);
}
.coverage-seg { display: block; height: 100%; transition: width 0.5s cubic-bezier(0.22, 1, 0.36, 1); }
.coverage-seg--real { background: linear-gradient(90deg, #34d399, #0d9488); }
.coverage-seg--proxy { background: linear-gradient(90deg, #a78bfa, #7c3aed); }
.coverage-seg--uncovered { background: #dfe6f1; }
.coverage-counts { display: flex; flex-wrap: wrap; gap: 4px 16px; color: var(--muted); font-size: 12.5px; }
.coverage-key { display: inline-flex; align-items: center; gap: 6px; }
.coverage-key::before { content: ''; width: 7px; height: 7px; border-radius: 2px; background: #dfe6f1; }
.coverage-key--proxy::before { background: linear-gradient(135deg, #a78bfa, #7c3aed); }
.coverage-meter p { margin: 5px 0 0; }
</style>
