<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiMessage from '@/ui/UiMessage.vue'
import UiTag from '@/ui/UiTag.vue'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import Cube3dScene, { type VisualCell } from '@/components/Cube3dScene.vue'
import { ApiError } from '@/services/api'
import { cubeDataSource, createCubeService } from '@/services/cube3d'
import { useAuthStore } from '@/stores/auth'
import {
  cubeFamilies, familyOf, formatMetric, levelLabels, measures,
  type Axes, type CellDetail, type CubeCell, type CubeDataService, type CubeMetadata,
  type CubeQuery, type CubeResult, type Filters, type Level, type Measure,
} from '@/types/cube3d'

const auth = useAuthStore()
const axisNames = ['X', 'Y', 'Z']
const levels = Object.keys(levelLabels) as Level[]
const axisLevels = (selected: Level) => levels.filter(level => level === selected || (level !== 'industry' && level !== 'nature'))
const commonFilters: Level[] = ['month', 'city', 'industryGroup', 'natureGroup']
const extraFilters: Level[] = ['year', 'quarter', 'county', 'industry', 'nature']
const showExtraFilters = ref(false)
const extraFilterCount = computed(() => extraFilters.filter(level => draft.value.filters[level]?.length).length)
const metricNames = Object.keys(measures) as Measure[]
const defaultQuery = (): CubeQuery => ({ axes: ['city', 'industryGroup', 'quarter'], filters: {} })
const limitHint = '维度组合超出上限。请在「调查期（月）」选择一个月份，再点击「查询」。如果仍超限，可再限定市州或行业，或将时间轴从「季度」改为「年」。'
const draft = ref<CubeQuery>(defaultQuery())
const applied = shallowRef<CubeQuery>()
const meta = shallowRef<CubeMetadata>()
const result = shallowRef<CubeResult>()
const detail = shallowRef<CellDetail>()
const selected = shallowRef<CubeCell>()
const scene = ref<InstanceType<typeof Cube3dScene>>()
const history = shallowRef<CubeQuery[]>([])
const metric = ref<Measure>('net')
const status = ref('')
const detailError = ref('')
const busy = ref(false)
const detailBusy = ref(false)
const sliceAxis = ref(2)
const slice = ref('')
let service: CubeDataService | undefined
let mounted = true
let detailRequest = 0

const key = (cell: CubeCell) => JSON.stringify(cell.coordinates)
const copy = ({ axes, filters }: CubeQuery): CubeQuery => ({
  axes: [...axes],
  filters: Object.fromEntries(Object.entries(filters).filter(([, ids]) => ids.length).map(([level, ids]) => [level, [...ids]])),
})
const axisTitles = computed(() => (applied.value?.axes ?? draft.value.axes).map(level => levelLabels[level]) as [string, string, string])
const colors = { loss: '#b44340', zero: '#a0afb8', gain: '#076781', missing: '#e5eaf0', lossLow: '#f5d3ce', gainLow: '#bae2eb' }
const cells = computed(() => result.value?.cells ?? [])
const extent = computed(() => cells.value.reduce(([min, max], cell) => {
  const value = cell.metrics[metric.value] ?? 0
  return [Math.min(min, value), Math.max(max, value)]
}, [0, 0]))
const shown = computed(() => cells.value.filter(cell => !slice.value || cell.coordinates[sliceAxis.value] === slice.value))
const slices = computed(() => result.value?.members[sliceAxis.value] ?? [])
const isTimeLevel = (level: Level) => familyOf(level) === 'time'
const filterMembers = (level: Level) => {
  const members = meta.value?.members[level] ?? []
  return isTimeLevel(level) ? [...members].reverse() : members
}
const timeSlice = computed(() => isTimeLevel((applied.value?.axes ?? draft.value.axes)[sliceAxis.value]))
const sliceOptions = computed(() => timeSlice.value ? [...slices.value].reverse() : slices.value)
const signed = computed(() => metric.value === 'net' || metric.value === 'rate')
const selectedMetrics = computed(() => detail.value?.metrics ?? selected.value?.metrics)
const periodObservations = computed(() => {
  const query = applied.value
  if (!query || query.axes.includes('month')) return false
  const monthFilters = query.filters.month
  return monthFilters?.length !== 1
})
const display = (value: number | null, measure = metric.value, observations = periodObservations.value) =>
  formatMetric(measure, value, observations)

function blend(from: string, to: string, weight: number) {
  const rgb = [1, 3, 5].map(index => {
    const start = parseInt(from.slice(index, index + 2), 16)
    const end = parseInt(to.slice(index, index + 2), 16)
    return Math.round(start + (end - start) * weight).toString(16).padStart(2, '0')
  })
  return '#' + rgb.join('')
}

const visual = computed<VisualCell[]>(() => {
  const positions = result.value?.members.map(axis => new Map(axis.map((member, i) => [member.id, i])))
  if (!positions) return []
  const [min, max] = extent.value
  return shown.value.map(cell => {
    const value = cell.metrics[metric.value]
    let color = colors.missing
    if (value === 0) color = colors.zero
    if (value !== null && value < 0) color = blend(colors.lossLow, colors.loss, value / min)
    if (value !== null && value > 0) color = blend(colors.gainLow, colors.gain, value / max)
    return { cell, color, index: cell.coordinates.map((id, axis) => positions[axis].get(id)!) as VisualCell['index'],
      label: label(cell) + ' · ' + display(value, metric.value, cell.periodCount > 1) }
  })
})

function label(cell: CubeCell) {
  return cell.coordinates.map((id, i) => result.value?.members[i].find(member => member.id === id)?.label ?? id).join(' / ')
}
function clearDetail() {
  detailRequest++
  selected.value = undefined
  detail.value = undefined
  detailError.value = ''
  detailBusy.value = false
}

async function run(query: CubeQuery) {
  if (!service || busy.value) return false
  busy.value = true
  status.value = ''
  try {
    const next = await service.queryCube(query)
    if (!mounted) return false
    const axisLimit = Math.min(40, meta.value!.maxAxisMembers)
    const cellLimit = Math.min(1800, meta.value!.maxCells)
    if (next.members.some(axis => axis.length > axisLimit) ||
        next.members.reduce((count, axis) => count * axis.length, 1) > cellLimit ||
        next.cells.length > cellLimit) {
      status.value = limitHint
      return false
    }
    const members = next.members.map(axis => new Set(axis.map(member => member.id)))
    if (members.length !== 3 || next.cells.some(cell =>
      cell.coordinates.length !== 3 || cell.coordinates.some((id, axis) => !members[axis].has(id)))) {
      throw new Error('聚合结果的坐标与轴成员不一致，请重新查询。')
    }
    result.value = next
    applied.value = query
    draft.value = copy(query)
    slice.value = ''
    clearDetail()
    return true
  } catch (error) {
    status.value = error instanceof ApiError && error.code === 'CUBE_LIMIT_EXCEEDED'
      ? limitHint
      : error instanceof Error ? error.message : '查询失败，请重试。'
    return false
  } finally { busy.value = false }
}
async function initialize() {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try {
    service = await createCubeService(auth.token ?? '', auth.can('PROVINCE.ANALYSIS.READ'))
    const metadata = await service.getMetadata()
    if (!mounted) return
    meta.value = metadata
    busy.value = false
    await run(copy(draft.value))
  } catch (error) {
    status.value = error instanceof Error ? error.message : '获取维度信息失败，请重试。'
  } finally { busy.value = false }
}
async function apply() {
  if (await run(copy(draft.value))) history.value = []
}
async function reset() {
  metric.value = 'net'
  sliceAxis.value = 2
  showExtraFilters.value = false
  if (await run(defaultQuery())) {
    history.value = []
    scene.value?.resetView()
  }
}
async function choose(cell: CubeCell) {
  const query = applied.value
  if (!query || !service) return
  const id = ++detailRequest
  selected.value = cell
  detail.value = undefined
  detailError.value = ''
  detailBusy.value = true
  try {
    const data = await service.queryCellDetail({ ...query, coordinates: cell.coordinates })
    if (id === detailRequest) detail.value = data
  } catch (error) {
    if (id === detailRequest) detailError.value = error instanceof Error ? error.message : '读取详情失败，请重试。'
  } finally { if (id === detailRequest) detailBusy.value = false }
}
function selectAxis(index: number, level: Level) {
  const next = [...draft.value.axes] as Axes
  const other = next.findIndex((item, i) => i !== index && familyOf(item) === familyOf(level))
  if (other !== -1) next[other] = next[index]
  next[index] = level
  draft.value.axes = next
}
const drillActions = computed(() => (applied.value?.axes ?? []).flatMap((level, index) => {
  const hierarchy: readonly Level[] = cubeFamilies[familyOf(level)]
  const child = hierarchy[hierarchy.indexOf(level) + 1]
  return child && detail.value?.members[child].length ? [{ level, index, child }] : []
}))
async function drill(level: Level, index: number, child: Level) {
  const previous = applied.value
  if (!previous || !selected.value) return
  const next = copy(previous)
  next.filters[level] = [selected.value.coordinates[index]]
  next.axes[index] = child
  if (await run(next)) history.value = [...history.value, previous]
}
async function back() {
  const previous = history.value.at(-1)
  if (previous && await run(previous)) history.value = history.value.slice(0, -1)
}
function changeSliceAxis() {
  slice.value = sliceOptions.value[0]?.id ?? ''
  updateSlice()
}
function chooseFromList(id: string) {
  const cell = shown.value.find(item => key(item) === id)
  if (cell) void choose(cell)
}
function updateSlice() {
  if (selected.value && !shown.value.includes(selected.value)) clearDetail()
}

onMounted(initialize)
onBeforeUnmount(() => { mounted = false; detailRequest++ })
</script>

<template>
  <section class="cube-page">
    <div class="page-heading">
      <div>
        <h1>多维分析</h1>
        <p>按调查期、地区、行业和企业性质分析岗位变化。</p>
      </div>
      <UiTag v-if="cubeDataSource === 'mock'" type="warning">本地演示</UiTag>
    </div>
    <UiMessage v-if="status" class="cube-alert" :title="status" type="error" :closable="false" show-icon />
    <UiButton v-if="!meta && status" @click="initialize">重新加载</UiButton>
    <UiCard v-if="meta" shadow="never">
      <el-form label-position="top" :disabled="busy" @submit.prevent="apply">
        <div class="cube-fields">
          <el-form-item v-for="(axis, index) in axisNames" :key="axis" :label="axis + ' 轴'">
            <el-select :model-value="draft.axes[index]" @change="selectAxis(index, $event)">
              <el-option v-for="level in axisLevels(draft.axes[index])" :key="level" :label="levelLabels[level]" :value="level" />
            </el-select>
          </el-form-item>
          <el-form-item label="统计指标">
            <el-select v-model="metric">
              <el-option v-for="item in metricNames" :key="item" :label="measures[item][0]" :value="item" />
            </el-select>
          </el-form-item>
        </div>
        <div class="cube-fields cube-filter-fields">
          <el-form-item v-for="level in commonFilters" :key="level" :label="levelLabels[level]">
            <el-select v-model="draft.filters[level]" :popper-class="isTimeLevel(level) ? 'survey-period-dropdown' : undefined" multiple filterable clearable collapse-tags placeholder="全部">
              <el-option v-for="item in filterMembers(level)" :key="item.id" :label="item.label" :value="item.id" />
            </el-select>
          </el-form-item>
        </div>
        <div v-show="showExtraFilters" id="cube-extra-filters" class="cube-fields">
          <el-form-item v-for="level in extraFilters" :key="level" :label="levelLabels[level]">
            <el-select v-model="draft.filters[level]" :popper-class="isTimeLevel(level) ? 'survey-period-dropdown' : undefined" multiple filterable clearable collapse-tags placeholder="全部">
              <el-option v-for="item in filterMembers(level)" :key="item.id" :label="item.label" :value="item.id" />
            </el-select>
          </el-form-item>
        </div>
        <div class="form-actions cube-filter-actions">
          <UiButton link type="primary" class="cube-extra-button" aria-controls="cube-extra-filters"
            :aria-expanded="showExtraFilters" @click="showExtraFilters = !showExtraFilters">
            {{ showExtraFilters ? '收起筛选' : '更多筛选' }}{{ extraFilterCount ? '（' + extraFilterCount + '）' : '' }}
          </UiButton>
          <UiButton @click="reset">重置</UiButton>
          <UiButton type="primary" native-type="submit" :loading="busy">查询</UiButton>
        </div>
      </el-form>
    </UiCard>

    <UiCard v-if="meta" class="business-card cube-results" shadow="never" :aria-busy="busy" v-loading="busy">
      <div class="cube-result-heading">
        <div>
          <h2>3D 数据立方体</h2>
          <p class="muted">{{ measures[metric][0] }}<span v-if="cells.length"> · {{ shown.length }} 个单元格</span></p>
        </div>
        <div class="heading-actions">
          <UiButton v-if="history.length" :disabled="busy" @click="back">返回上一级</UiButton>
          <UiButton v-if="cells.length" @click="scene?.resetView()">重置视角</UiButton>
        </div>
      </div>
      <el-form v-if="cells.length" class="cube-slices" label-position="top" @submit.prevent>
        <el-form-item label="切片轴">
          <el-select v-model="sliceAxis" @change="changeSliceAxis">
            <el-option v-for="(name, index) in axisTitles" :key="index" :value="index" :label="axisNames[index] + ' · ' + name" />
          </el-select>
        </el-form-item>
        <el-form-item label="显示层">
          <el-select v-model="slice" :popper-class="timeSlice ? 'survey-period-dropdown with-all-periods' : undefined" placeholder="全部层" @change="updateSlice">
            <el-option label="全部层" value="" />
            <el-option v-for="member in sliceOptions" :key="member.id" :value="member.id" :label="member.label" />
          </el-select>
        </el-form-item>
        <p class="muted">换轴后显示该轴的第一层。选择「全部层」可恢复完整立方体。</p>
      </el-form>
      <p v-if="result && cells.length" class="cube-view-hint muted">拖动旋转，滚轮缩放，右键拖动平移。</p>
      <div v-if="result && cells.length" class="cube-result-grid">
        <div class="cube-main">
          <Cube3dScene ref="scene" :cells="visual" :members="result.members" :axes="axisTitles" :selected="selected" @select="choose" />
          <div class="cube-legend" aria-label="颜色图例">
            <span v-if="signed && extent[0] < 0"><i class="range" :style="{ background: 'linear-gradient(90deg,' + colors.loss + ',' + colors.lossLow + ')' }" />{{ display(extent[0]) }} → 0</span>
            <span><i :style="{ background: colors.zero }" />{{ display(0) }}</span>
            <span v-if="extent[1] > 0"><i class="range" :style="{ background: 'linear-gradient(90deg,' + colors.gainLow + ',' + colors.gain + ')' }" />0 → {{ display(extent[1]) }}</span>
            <span><i :style="{ background: colors.missing }" />指标无值 · 空位为无样本</span>
          </div>
          <el-form class="cube-lookup" label-position="top" @submit.prevent>
            <el-form-item label="查看单元格">
              <el-select :model-value="selected ? key(selected) : ''" filterable placeholder="搜索维度组合" @change="chooseFromList">
                <el-option v-for="item in visual" :key="key(item.cell)" :label="item.label" :value="key(item.cell)" />
              </el-select>
            </el-form-item>
          </el-form>
          <p class="cube-footnote muted">跨期岗位为各期累计人次，企业按编号去重。占比按汇总净变化除以汇总建档岗位计算。</p>
        </div>
        <aside class="cube-details" :aria-busy="detailBusy">
          <h3>单元格详情</h3>
          <p v-if="!selected" class="muted">点击立方体中的数据块，或通过单元格列表选择。</p>
          <template v-else-if="selectedMetrics">
            <p class="cube-selection">{{ label(selected) }}</p>
            <strong class="cube-metric-value">{{ display(selectedMetrics[metric], metric, (detail?.members.month.length ?? selected.periodCount) > 1) }}</strong>
            <p>{{ measures[metric][0] }}</p>
            <p v-if="selectedMetrics.companies === null">当前单元格已无合格样本，请重新查询以更新立方体。</p>
            <p v-else-if="selectedMetrics[metric] === null">当前指标无值。建档岗位为零时不计算变化占比。</p>
            <p v-if="detailBusy" role="status">正在读取详情…</p>
            <template v-if="detailError"><p role="alert">{{ detailError }}</p><UiButton size="small" @click="choose(selected)">重试</UiButton></template>
            <template v-if="detail">
              <dl class="cube-dimensions">
                <dt>地区</dt><dd>{{ detail.members.county.map(item => item.label).join('、') || detail.members.city.map(item => item.label).join('、') || '—' }}</dd>
                <dt>行业</dt><dd>{{ detail.members.industry.map(item => item.label).join('、') || '—' }}</dd>
                <dt>企业性质</dt><dd>{{ detail.members.nature.map(item => item.label).join('、') || '—' }}</dd>
                <dt>调查期</dt><dd>{{ detail.members.month.map(item => item.label).join('、') || '—' }}</dd>
              </dl>
              <dl class="cube-metrics">
                <template v-for="item in metricNames.filter(key => key !== metric)" :key="item">
                  <dt>{{ measures[item][0] }}</dt><dd>{{ display(detail.metrics[item], item, detail.members.month.length > 1) }}</dd>
                </template>
              </dl>
              <div class="cube-actions">
                <UiButton v-for="{ level, index, child } in drillActions" :key="level" size="small" :disabled="busy"
                  @click="drill(level, index, child)">下钻至{{ levelLabels[child] }}</UiButton>
              </div>
              <p v-if="!drillActions.length">当前单元格的坐标轴已无可下钻层级。</p>
            </template>
          </template>
        </aside>
      </div>
      <el-empty v-else-if="result" description="当前筛选无合格样本，请调整筛选范围。" :image-size="72" />
    </UiCard>
    <p v-else-if="busy" class="muted" role="status">正在加载维度与指标…</p>
  </section>
</template>

<style scoped>
.cube-page, .cube-main, .cube-details { min-width: 0; }
.cube-alert { margin-bottom: 16px; }
.cube-fields { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0 16px; }
.cube-filter-fields {
  padding: 14px 16px 2px;
  border: 1px solid #eaeeff;
  border-radius: 16px;
  background: linear-gradient(135deg, #f6f8ff, #fbfaff);
}
.cube-fields :deep(.el-form-item), .cube-slices :deep(.el-form-item) { margin-bottom: 12px; }
.cube-filter-actions { margin-top: 6px; }
.cube-extra-button { margin-inline-end: auto; }
.cube-result-heading { display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: 8px 16px; margin-bottom: 14px; }
.cube-result-heading h2 { display: flex; align-items: center; gap: 10px; margin: 0 0 5px; font-size: 19px; font-weight: 750; }
.cube-result-heading h2::before {
  content: '';
  flex: none;
  width: 4px;
  height: 20px;
  border-radius: 99px;
  background: var(--grad-brand);
}
.cube-details h3 { margin: 0 0 6px; font-size: 16px; font-weight: 750; }
.cube-result-heading p { margin: 0; }
.cube-slices {
  display: grid;
  grid-template-columns: minmax(130px, 184px) minmax(130px, 220px) minmax(0, 1fr);
  gap: 0 12px;
  align-items: end;
  padding: 12px 14px 0;
  border: 1px solid #e8edf8;
  border-radius: 14px;
  background: #f8fafd;
}
.cube-slices p { margin: 0 0 17px; }
.cube-result-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(224px, 27%); gap: 22px; align-items: start; }
.cube-details {
  padding: 18px;
  border: 1px solid #e6ebfa;
  border-radius: 18px;
  background: linear-gradient(160deg, #f6f8ff 0%, #fbfaff 55%, #fff 100%);
  box-shadow: 0 1px 2px rgb(15 23 42 / 3%), 0 14px 30px -26px rgb(15 23 42 / 40%);
  overflow-wrap: anywhere;
}
.cube-details p { margin: 5px 0 9px; }
.cube-selection {
  display: inline-flex;
  padding: 3px 10px;
  border-radius: 999px;
  background: #eef2ff;
  color: #4338ca !important;
  font-size: 12px;
  font-weight: 650;
  box-shadow: inset 0 0 0 1px #e0e6ff;
}
.cube-legend { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 0; color: var(--muted); font-size: 12.5px; }
.cube-legend span {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border: 1px solid #e8edf6;
  border-radius: 999px;
  background: #f7f9fd;
}
.cube-legend i { display: inline-block; width: 12px; height: 10px; margin-inline-end: 5px; border-radius: 3px; border: 1px solid var(--line); }
.cube-legend .range { width: 28px; }
.cube-lookup :deep(.el-form-item) { margin-bottom: 10px; }
.cube-footnote { margin: 0; }
.cube-view-hint { margin: 8px 0; }
.cube-metric-value {
  display: inline-block;
  margin: 4px 0 2px;
  background: linear-gradient(100deg, #4f46e5, #7c3aed 60%, #0891b2);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}
.cube-dimensions, .cube-metrics { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px 12px; margin: 0; padding: 12px 0; border-top: 1px dashed #dfe6f2; font-size: 12.5px; }
.cube-details dt { color: var(--muted); }
.cube-details dd { margin: 0; text-align: right; color: var(--ink-2); }
.cube-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-block: 10px; }
.cube-actions .ui-button { margin: 0; }
@media (max-width: 1050px) {
  .cube-result-grid { grid-template-columns: minmax(0, 1fr); }
  .cube-details { padding: 16px; }
}
@media (max-width: 680px) {
  .cube-fields, .cube-slices { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 10px; }
  .cube-slices p { grid-column: 1 / -1; margin: 0 0 10px; }
}
</style>
