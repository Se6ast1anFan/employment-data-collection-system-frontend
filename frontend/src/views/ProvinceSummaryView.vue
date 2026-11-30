<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiMessage from '@/ui/UiMessage.vue'
import RemoteSortedTable from '@/components/RemoteSortedTable.vue'
import { createPagedTableSort } from '@/utils/pagedTableSort'
import SortableTableColumn from '@/components/SortableTableColumn.vue'
import SummaryCityToolbar from '@/components/SummaryCityToolbar.vue'
import { computed, nextTick, onActivated, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { managementProvider as api, saveDownload, type DataFilter } from '@/services/management'
import { apiMode } from '@/services/auth'
import { reportProvider } from '@/services/report'
import { useAuthStore } from '@/stores/auth'
import EnterpriseFilingLink from '@/components/EnterpriseFilingLink.vue'
import RegionPicker from '@/components/RegionPicker.vue'
import type { SurveyPeriod } from '@/types/report'
import type { CitySummary, Summary, EffectiveReportRow, EnterpriseInfoRow } from '@/types/management'
import { formLabels } from '@/utils/report'
import { formatBeijingTime } from '@/utils/filing'
import { effectiveReportText } from '@/utils/management'

const route = useRoute()
const auth = useAuthStore()
const periods = ref<SurveyPeriod[]>([])
const periodCode = ref('')
const regionCode = ref<string | null>(null)
const regionLevel = ref<number>()
const appliedRegionLevel = ref<number>()
const summary = ref<Summary | null>(null)
const reports = ref<EffectiveReportRow[]>([])
const enterprises = ref<EnterpriseInfoRow[]>([])
const total = ref(0)
const enterpriseTotal = ref(0)
const page = ref(1)
const enterprisePage = ref(1)
const busy = ref(false)
const error = ref('')
const applied = ref<DataFilter | null>(null)
const reportCity = ref('')
const enterpriseCity = ref('')
const cities = computed(() => summary.value?.cities.filter(city => city.cityRegionCode) ?? [])
const reportHeading = ref<HTMLElement>()
const traceId = ref('')
const pageSize = 5
const reportSort = createPagedTableSort()
const enterpriseSort = createPagedTableSort()
const fetchReports = async (query: DataFilter & { page: number; size: number }, token: string) => (await api.reports(query, token)).data
const fetchEnterprises = async (query: DataFilter & { page: number; size: number }, token: string) => (await api.enterprises(query, token)).data
let refreshAfterCorrection = false

const enterpriseColumns: Partial<Record<keyof EnterpriseInfoRow, string>> = {
  periodCode: '调查期', reportId: '报表ID', submissionVersion: '提交版本', orgId: '企业ID',
  organizationCode: '组织机构代码', enterpriseName: '企业名称', regionName: '地区', natureName: '企业性质',
  industryName: '所属行业', mainBusiness: '主要经营业务', contactName: '联系人', addressName: '联系地址',
  postalCode: '邮政编码', contactPhone: '联系电话', fax: '传真', email: '邮箱', filingSource: '备案来源',
  filingId: '备案ID', filingVersion: '备案版本',
}
const sourceLabels = {
  SNAPSHOT_VERSION: '提交时备案版本', CURRENT_FALLBACK: '当前备案回退（非历史冻结值）', UNAVAILABLE: '备案不可用',
}

function cityFilter(query: DataFilter, city: string, level?: number): DataFilter {
  return city && level !== 3 ? { ...query, regionCode: city } : query
}

async function run(fn: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await fn() }
  catch (cause) { error.value = (cause as Error).message }
  finally { busy.value = false }
}

async function load(restore = false, initialCity = '') {
  if (!restore && !periodCode.value) { error.value = '请选择调查期'; return }
  const q = restore ? applied.value : { periodCode: periodCode.value, regionCode: regionCode.value || undefined }
  if (!q) return
  const level = restore ? appliedRegionLevel.value : regionLevel.value
  await run(async () => {
    const token = auth.token!
    const { data: nextSummary } = await api.summary(q, token)
    const city = restore ? reportCity.value : initialCity
    const infoCity = restore ? enterpriseCity.value : ''
    const reportQuery = cityFilter(q, city, level)
    const infoQuery = cityFilter(q, infoCity, level)
    const reportPage = restore && city === reportCity.value ? page.value : 1
    const infoPage = restore ? enterprisePage.value : 1
    const [reportResult, infoResult] = await Promise.all([
      reportSort.read({ ...reportQuery, page: reportPage - 1, size: pageSize }, query => fetchReports(query, token)),
      enterpriseSort.read({ ...infoQuery, page: infoPage - 1, size: pageSize }, query => fetchEnterprises(query, token)),
    ])
    const lastReportPage = Math.max(1, Math.ceil(reportResult.total / pageSize))
    const lastInfoPage = Math.max(1, Math.ceil(infoResult.total / pageSize))
    const [finalReports, finalInfo] = await Promise.all([
      reportResult.page < lastReportPage ? reportResult : reportSort.read({ ...reportQuery, page: lastReportPage - 1, size: pageSize }, query => fetchReports(query, token), true),
      infoResult.page < lastInfoPage ? infoResult : enterpriseSort.read({ ...infoQuery, page: lastInfoPage - 1, size: pageSize }, query => fetchEnterprises(query, token), true),
    ])
    summary.value = nextSummary
    reportCity.value = city
    enterpriseCity.value = infoCity
    reports.value = finalReports.items
    total.value = finalReports.total
    enterprises.value = finalInfo.items
    enterpriseTotal.value = finalInfo.total
    page.value = finalReports.page + 1
    enterprisePage.value = finalInfo.page + 1
    applied.value = q
    appliedRegionLevel.value = level
  })
}

async function loadReports(city: string, requestedPage = 1, reuse = false) {
  if (!applied.value) return
  const q = cityFilter(applied.value, city, appliedRegionLevel.value)
  await run(async () => {
    const token = auth.token!
    const data = await reportSort.read({ ...q, page: requestedPage - 1, size: pageSize }, query => fetchReports(query, token), reuse)
    reports.value = data.items
    total.value = data.total
    page.value = data.page + 1
    reportCity.value = city
  })
}

async function showCity(city: CitySummary) {
  if (busy.value || !city.cityRegionCode) return
  await loadReports(city.cityRegionCode)
  if (error.value) return
  await focusReportHeading()
}

async function focusReportHeading() {
  await nextTick()
  reportHeading.value?.focus({ preventScroll: true })
  reportHeading.value?.scrollIntoView({ block: 'start' })
}

async function loadEnterprises(city: string, requestedPage = 1, reuse = false) {
  if (!applied.value) return
  const q = cityFilter(applied.value, city, appliedRegionLevel.value)
  await run(async () => {
    const token = auth.token!
    const data = await enterpriseSort.read({ ...q, page: requestedPage - 1, size: pageSize }, query => fetchEnterprises(query, token), reuse)
    enterprises.value = data.items
    enterpriseTotal.value = data.total
    enterprisePage.value = data.page + 1
    enterpriseCity.value = city
  })
}

async function exportFile(kind: 'reports' | 'enterprise-info') {
  if (!applied.value) return
  const city = kind === 'reports' ? reportCity.value : enterpriseCity.value
  const q = cityFilter(applied.value, city, appliedRegionLevel.value)
  await run(async () => saveDownload(await api.export(kind, q, auth.token!)))
}

onBeforeRouteLeave(to => {
  refreshAfterCorrection = to.matched.at(-1)?.path === '/province/data/reports/:reportId'
})
onActivated(() => {
  if (!refreshAfterCorrection) return
  refreshAfterCorrection = false
  void load(true)
})
onMounted(async () => {
  const requested = route.query.periodCode
  const city = typeof route.query.cityCode === 'string' ? route.query.cityCode : ''
  if (auth.can('PROVINCE.PERIOD.READ')) {
    await run(async () => {
      const { data } = await reportProvider.periods(auth.token!)
      const demo = apiMode === 'mock' ? (await import('@/mock/chartFixtures')).chartDemoPeriods : []
      periods.value = [...data.items, ...demo]
    })
  }
  if (typeof requested === 'string' && requested) {
    periodCode.value = requested
    await load(false, city)
    if (city && summary.value && !error.value) await focusReportHeading()
  }
})
</script>

<template>
  <section>
    <h1>按调查期汇总与有效数据</h1>
    <p>只统计本省已省审通过、未作废报表的最新提交版本，人数和原因使用有效修订值。净变化＝调查期人数－建档期人数。</p>
    <UiMessage v-if="error" :title="error" type="error" :closable="false" />
    <UiCard v-loading="busy" shadow="never">
      <el-form inline :disabled="busy" @submit.prevent="load()">
        <el-form-item label="调查期">
          <el-select v-if="auth.can('PROVINCE.PERIOD.READ')" v-model="periodCode" style="width:260px">
            <el-option v-for="p in periods" :key="p.code" :label="p.label" :value="p.code" />
          </el-select>
          <el-input v-else v-model="periodCode" maxlength="32" placeholder="输入调查期代码" />
        </el-form-item>
        <el-form-item label="地区子树"><RegionPicker v-model="regionCode" any-level @region-level="regionLevel = $event" /></el-form-item>
        <UiButton type="primary" native-type="submit" :disabled="busy">查询 / 刷新</UiButton>
      </el-form>
      <template v-if="summary">
        <h2>{{ summary.periodLabel }}</h2>
        <p>当前结果：{{ applied?.periodCode }} · 地区 {{ applied?.regionCode || '全省' }}；更改筛选后请重新查询。</p>
        <dl class="summary-metrics">
          <div><dt>企业数</dt><dd>{{ summary.enterpriseCount }}</dd></div>
          <div><dt>建档期人数合计</dt><dd>{{ summary.baselineEmploymentTotal }}</dd></div>
          <div><dt>调查期人数合计</dt><dd>{{ summary.periodEmploymentTotal }}</dd></div>
          <div><dt>净变化</dt><dd>{{ summary.netChange }}</dd></div>
        </dl>
        <el-table :data="summary.cities" empty-text="本期无符合条件的企业">
          <SortableTableColumn prop="cityName" label="城市" min-width="180">
            <template #default="{ row }">
              <button v-if="row.cityRegionCode" type="button" class="city-link" :disabled="busy" @click="showCity(row as CitySummary)">{{ row.cityName }}</button>
              <span v-else>{{ row.cityName }}</span>
            </template>
          </SortableTableColumn>
          <SortableTableColumn prop="enterpriseCount" label="企业数" />
          <SortableTableColumn prop="baselineEmploymentTotal" label="建档期人数合计" />
          <SortableTableColumn prop="periodEmploymentTotal" label="调查期人数合计" />
          <SortableTableColumn prop="netChange" label="净变化" />
        </el-table>

        <h2 ref="reportHeading" tabindex="-1">有效企业报表</h2>
        <p v-if="summary.demoOnly" class="muted">图表演示报表，仅供查看与导出。</p>
        <SummaryCityToolbar :city-code="reportCity" :cities="cities" label="有效企业报表所属城市" :disabled="busy" @change="loadReports">
          <UiButton v-if="auth.can('PROVINCE.DATA.EXPORT')" :disabled="busy" @click="exportFile('reports')">导出全部匹配报表 Excel</UiButton>
        </SummaryCityToolbar>
        <RemoteSortedTable :data="reports" empty-text="暂无符合条件的报表" @sort-change="if (!busy) { reportSort.setSort($event); loadReports(reportCity, 1, true) }">
          <SortableTableColumn prop="reportId" label="报表ID" />
          <SortableTableColumn prop="submissionVersion" label="提交版本" min-width="104" class-name="summary-nowrap" />
          <SortableTableColumn prop="orgId" label="企业ID" />
          <SortableTableColumn prop="enterpriseName" label="企业名称" min-width="160">
            <template #default="{ row }">
              <span v-if="summary.demoOnly">{{ row.enterpriseName }}</span>
              <EnterpriseFilingLink v-else :name="row.enterpriseName" :enterprise-org-id="row.orgId" />
            </template>
          </SortableTableColumn>
          <SortableTableColumn prop="organizationCode" label="组织机构代码" min-width="140">
            <template #default="{ row }">{{ row.organizationCode?.trim() || '未登记' }}</template>
          </SortableTableColumn>
          <SortableTableColumn prop="cityName" label="城市" />
          <SortableTableColumn prop="regionName" label="地区" />
          <SortableTableColumn :prop="'effectiveForm.' + field" :sort-value="row => row.effectiveForm[field] == null ? null : effectiveReportText(row as EffectiveReportRow, field)" v-for="(label, field) in formLabels" :key="field" :label="label" min-width="150">
            <template #default="{ row }">{{ effectiveReportText(row as EffectiveReportRow, field) }}</template>
          </SortableTableColumn>
          <SortableTableColumn prop="netChange" :sort-value="row => row.effectiveForm.periodEmploymentCount - row.effectiveForm.baselineEmploymentCount" label="净变化">
            <template #default="{ row }">{{ row.effectiveForm.periodEmploymentCount - row.effectiveForm.baselineEmploymentCount }}</template>
          </SortableTableColumn>
          <SortableTableColumn prop="correctionCount" label="修订次数" min-width="104" class-name="summary-nowrap" />
          <SortableTableColumn prop="lastCorrectedAt" label="最近修订时间" min-width="180">
            <template #default="{ row }">{{ formatBeijingTime(row.lastCorrectedAt) }}</template>
          </SortableTableColumn>
          <el-table-column v-if="!summary.demoOnly" label="操作" fixed="right" width="120">
            <template #default="{ row }"><RouterLink :to="'/province/data/reports/' + row.reportId">修订 / 追溯</RouterLink></template>
          </el-table-column>
        </RemoteSortedTable>
        <el-pagination :current-page="page" :disabled="busy" :total="total" :page-size="pageSize" layout="total,prev,pager,next"
          @update:current-page="loadReports(reportCity, $event, true)" />

        <h2>报送期企业信息</h2>
        <p>用于核对每份有效报表提交时的企业备案资料，包括所属行业、企业性质和联系方式。缺少历史备案版本时，列表会标明资料来源。</p>
        <SummaryCityToolbar :city-code="enterpriseCity" :cities="cities" label="报送期企业信息所属城市" :disabled="busy" @change="loadEnterprises">
          <UiButton v-if="auth.can('PROVINCE.DATA.EXPORT')" :disabled="busy" @click="exportFile('enterprise-info')">导出全部匹配企业信息 Excel</UiButton>
        </SummaryCityToolbar>
        <RemoteSortedTable :data="enterprises" empty-text="暂无符合条件的企业信息" @sort-change="if (!busy) { enterpriseSort.setSort($event); loadEnterprises(enterpriseCity, 1, true) }">
          <SortableTableColumn :prop="field" :sort-labels="field === 'filingSource' ? sourceLabels : undefined" v-for="(label, field) in enterpriseColumns" :key="field" :label="label" min-width="150">
            <template #default="{ row }">{{ field === 'filingSource' ? sourceLabels[row.filingSource as keyof typeof sourceLabels] : row[field] ?? '—' }}</template>
          </SortableTableColumn>
        </RemoteSortedTable>
        <el-pagination :current-page="enterprisePage" :disabled="busy" :total="enterpriseTotal" :page-size="pageSize" layout="total,prev,pager,next"
          @update:current-page="loadEnterprises(enterpriseCity, $event, true)" />
      </template>
      <el-empty v-else description="请选择调查期并查询" />
    </UiCard>
    <h2>按报表 ID 追溯</h2>
    <p>已作废报表仍可凭原报表 ID 查看原值、修订和作废记录。</p>
    <el-input v-model="traceId" placeholder="报表 ID" style="width:220px" />
    <RouterLink v-if="/^[1-9][0-9]*$/.test(traceId)" :to="'/province/data/reports/' + traceId">打开追溯详情</RouterLink>
  </section>
</template>

<style scoped>
:deep(th.summary-nowrap .table-sort-trigger) { white-space: nowrap; }
.summary-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin: 16px 0 20px; }
.summary-metrics div {
  position: relative;
  overflow: hidden;
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: linear-gradient(145deg, #f7f9ff, #fff 58%);
  box-shadow: 0 1px 2px rgb(15 23 42 / 3%);
}
.summary-metrics div::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 4px; background: var(--grad-brand); }
.summary-metrics div:nth-child(2)::before { background: linear-gradient(180deg, #0ea5e9, #0891b2); }
.summary-metrics div:nth-child(3)::before { background: linear-gradient(180deg, #10b981, #0d9488); }
.summary-metrics div:nth-child(4)::before { background: linear-gradient(180deg, #8b5cf6, #6d28d9); }
.summary-metrics dt { color: var(--muted); font-size: 12.5px; font-weight: 600; }
.summary-metrics dd { margin: 6px 0 0; font-size: 28px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.2; }
.summary-metrics div:nth-child(1) dd { color: #1d4ed8; }
.summary-metrics div:nth-child(2) dd { color: #0e7490; }
.summary-metrics div:nth-child(3) dd { color: #0f8a67; }
.summary-metrics div:nth-child(4) dd { color: #6d28d9; }
.city-link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  text-align: start;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}
.city-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
