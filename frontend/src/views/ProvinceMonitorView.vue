<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiMessage from '@/ui/UiMessage.vue'
import UiTag from '@/ui/UiTag.vue'
import SortableTableColumn from '@/components/SortableTableColumn.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import PercentageProgress from '@/components/PercentageProgress.vue'
import { getAdmin } from '@/services/admin'
import { apiMode } from '@/services/auth'
import { useAuthStore } from '@/stores/auth'
import { adminError } from '@/utils/admin'
import { formatBeijingTime } from '@/utils/filing'
import type { Check, Monitor, SizeMetric } from '@/types/admin'

const auth = useAuthStore()
const sample = ref<Monitor>()
const busy = ref(false)
const error = ref('')
let cancelRefresh: (() => void) | undefined
let timer: ReturnType<typeof setInterval>
const statusLabels: Record<Check['status'], string> = { UP: '正常', DOWN: '故障', UNKNOWN: '不可用' }
const statusTypes = { UP: 'success', DOWN: 'danger', UNKNOWN: 'info' } as const
function bytes(value: number | null) {
  if (value === null) return '—'
  return `${(value / 1024 ** 3).toLocaleString('zh-CN', { maximumFractionDigits: 2 })} GiB`
}
function percent(value: number | null) {
  return value !== null && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null
}
function usage({ usedBytes, totalBytes }: SizeMetric) {
  return usedBytes !== null && totalBytes !== null && totalBytes > 0 ? percent(usedBytes / totalBytes * 100) : null
}
const checkPercent: Record<Check['status'], number | null> = { UP: 100, DOWN: 0, UNKNOWN: null }
const metrics = computed(() => {
  if (!sample.value) return []
  const { cpu, memory, disk } = sample.value
  return [
    { label: 'CPU 使用率', check: cpu, percent: percent(cpu.usagePercent) },
    { label: '内存使用率', check: memory, percent: usage(memory), value: bytes(memory.usedBytes) + ' / ' + bytes(memory.totalBytes) },
    { label: '磁盘使用率', check: disk, percent: usage(disk), value: bytes(disk.usedBytes) + ' / ' + bytes(disk.totalBytes) },
  ]
})
const services = computed(() => sample.value ? [
  { label: '业务后端', ...sample.value.backend },
  { label: 'MySQL', ...sample.value.mysql },
  { label: 'RabbitMQ', ...sample.value.rabbitmq },
  { label: '模拟国家接收端', ...sample.value.nationalReceiver },
] : [])
async function refresh() {
  if (busy.value) return
  const request = new AbortController()
  busy.value = true
  error.value = ''
  const timeout = setTimeout(() => {
    cancel()
    error.value = '监控请求超过 15 秒，请点击「刷新监控」重试。'
    busy.value = false
  }, 15_000)
  function cancel() {
    clearTimeout(timeout)
    request.abort()
    cancelRefresh = undefined
  }
  cancelRefresh = cancel
  try {
    const api = await getAdmin()
    if (request.signal.aborted) return
    const { data } = await api.monitor(auth.token!, request.signal)
    if (request.signal.aborted) return
    if (!data?.cpu || !data.memory || !data.disk) {
      error.value = '服务未返回完整的监控数据，请点击「刷新监控」重试。'
      return
    }
    sample.value = data
  } catch (cause) {
    if (!request.signal.aborted) error.value = adminError(cause)
  } finally {
    clearTimeout(timeout)
    if (!request.signal.aborted) {
      cancelRefresh = undefined
      busy.value = false
    }
  }
}
onMounted(() => { void refresh(); timer = setInterval(refresh, 30_000) })
onBeforeUnmount(() => { clearInterval(timer); cancelRefresh?.() })
</script>

<template>
  <section class="admin-workbench">
    <div class="page-heading">
      <div><h1>系统监控</h1><p>每 30 秒刷新一次。检查时间使用北京时间。</p></div>
      <UiButton :loading="busy" @click="refresh">刷新监控</UiButton>
    </div>
    <UiMessage v-if="apiMode === 'mock'" title="本地 Mock 未采集服务器指标。" type="info" :closable="false" />
    <UiMessage v-if="error" :title="sample ? '刷新失败，以下为上次采样。' + error : error" type="error" :closable="false" />
    <UiCard :aria-busy="busy" shadow="never">
      <template v-if="sample">
        <p class="muted">采样时间 {{ formatBeijingTime(sample.sampledAt) }}</p>
        <h2>主机资源</h2>
        <dl class="monitor-resources">
          <div v-for="metric in metrics" :key="metric.label">
            <dt>{{ metric.label }}</dt>
            <dd><PercentageProgress :label="metric.label" :value="metric.percent" /></dd>
            <dd v-if="metric.value" class="muted">已用 / 总量 {{ metric.value }}</dd>
            <dd><UiTag :type="statusTypes[metric.check.status]">{{ statusLabels[metric.check.status] }}</UiTag></dd>
            <dd class="muted">检查于 {{ formatBeijingTime(metric.check.checkedAt) }}</dd>
          </div>
        </dl>
        <h2>服务检查</h2>
        <p class="muted">进度条表示本次检查结果。正常为 100%，故障为 0%，无法判定时显示 —%。</p>
        <el-table :data="services">
          <SortableTableColumn prop="label" label="服务" min-width="135" />
          <SortableTableColumn prop="percent" :sort-value="row => checkPercent[(row as Check).status]" label="本次检查结果" min-width="145"><template #default="{ row }">
            <PercentageProgress v-if="row.label" :label="row.label + '检查结果'" :value="checkPercent[(row as Check).status] ?? null" />
          </template></SortableTableColumn>
          <SortableTableColumn prop="status" :sort-labels="statusLabels" label="状态" width="112"><template #default="{ row }">
            <UiTag :type="statusTypes[(row as Check).status]">{{ statusLabels[(row as Check).status] }}</UiTag>
          </template></SortableTableColumn>
          <SortableTableColumn prop="version" label="版本" min-width="120"><template #default="{ row }">{{ row.version || '—' }}</template></SortableTableColumn>
          <SortableTableColumn prop="startedAt" label="启动时间" min-width="170"><template #default="{ row }">{{ formatBeijingTime(row.startedAt) }}</template></SortableTableColumn>
          <SortableTableColumn prop="checkedAt" label="最近检查时间" min-width="170"><template #default="{ row }">{{ formatBeijingTime(row.checkedAt) }}</template></SortableTableColumn>
        </el-table>
      </template>
      <p v-else-if="busy" class="monitor-loading" role="status">正在读取监控数据…</p>
      <el-empty v-else description="暂无采样，可点击刷新监控重试" />
    </UiCard>
  </section>
</template>

<style scoped>
.monitor-loading { margin: 0; padding: 20px 0; color: var(--muted); text-align: center; }
.monitor-resources { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; }
.monitor-resources > div {
  position: relative;
  overflow: hidden;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: linear-gradient(150deg, #f7f9ff, #fff 62%);
  box-shadow: 0 1px 2px rgb(15 23 42 / 3%);
}
.monitor-resources > div::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 3px;
  background: var(--grad-brand);
}
.monitor-resources > div:nth-child(3n + 2)::before { background: linear-gradient(90deg, #10b981, #0d9488); }
.monitor-resources > div:nth-child(3n)::before { background: linear-gradient(90deg, #f59e0b, #ea580c); }
.monitor-resources dt { color: var(--muted); font-size: 12.5px; font-weight: 600; }
.monitor-resources dd { margin: 6px 0 0; }
</style>
