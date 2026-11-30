<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiMessage from '@/ui/UiMessage.vue'
import UiTag from '@/ui/UiTag.vue'
import { tablePageSize } from '@/config/pagination'
import RemoteSortedTable from '@/components/RemoteSortedTable.vue'
import { createPagedTableSort } from '@/utils/pagedTableSort'
import SortableTableColumn from '@/components/SortableTableColumn.vue'
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { revisionProvider } from '@/services/revision'
import { reportProvider } from '@/services/report'
import { useAuthStore } from '@/stores/auth'
import { formatBeijingTime } from '@/utils/filing'
import { orderedPeriods } from '@/utils/week6'
import { filingProgressLabels, reportProgressLabels, reportFilterLabels, reportFilterStates } from '@/utils/revision'
import type { FilingProgressStatus, ProgressQuery, ProgressResult, ReportProgressFilter } from '@/types/revision'
import type { SurveyPeriod } from '@/types/report'
import RegionPicker from '@/components/RegionPicker.vue'
import CoverageMeter from '@/components/CoverageMeter.vue'
import EnterpriseFilingLink from '@/components/EnterpriseFilingLink.vue'

const route = useRoute(), auth = useAuthStore()
const periods = ref<SurveyPeriod[]>([])
const periodCode = ref(typeof route.query.periodCode === 'string' ? route.query.periodCode : '')
const cityCode = ref<string | null>(typeof route.query.cityCode === 'string' ? route.query.cityCode : null)
const filingStatus = ref<FilingProgressStatus>()
const reportStatus = ref<ReportProgressFilter>()
const result = ref<ProgressResult>()
const applied = ref<ProgressQuery>()
const page = ref(1)
const busy = ref(false)
const error = ref('')
const sort = createPagedTableSort()

async function query(reset = true) {
  if (busy.value || !periodCode.value) return
  const q: ProgressQuery = reset
    ? { periodCode: periodCode.value, cityCode: cityCode.value, filingStatus: filingStatus.value, reportStatus: reportStatus.value, page: 0, size: tablePageSize }
    : { ...applied.value!, page: page.value - 1 }
  busy.value = true
  error.value = ''
  try {
    const token = auth.token!
    const data = await sort.read(q, async conditions => (await revisionProvider.progress(conditions, token)).data, !reset)
    result.value = data
    applied.value = q
    page.value = data.page + 1
  } catch (e) {
    result.value = undefined
    applied.value = undefined
    error.value = (e as Error).message
  } finally { busy.value = false }
}
function filingOnly(status?: FilingProgressStatus) {
  filingStatus.value = status
  reportStatus.value = undefined
  void query()
}
function reportOnly(status: ReportProgressFilter) {
  filingStatus.value = undefined
  reportStatus.value = status
  void query()
}
onMounted(async () => {
  busy.value = true
  try {
    if (auth.can('PROVINCE.PERIOD.READ')) periods.value = orderedPeriods((await reportProvider.periods(auth.token!)).data.items.filter(p => !p.legacy)).reverse()
    if (auth.can('PROVINCE.PERIOD.READ') && !periods.value.some(p => p.code === periodCode.value)) periodCode.value = periods.value[0]?.code ?? ''
  } catch (e) { error.value = (e as Error).message }
  finally { busy.value = false }
  if (periodCode.value && !error.value) await query()
})
</script>

<template>
  <section>
    <div class="page-heading"><div><h1>企业进度查询</h1><p>当前备案和本期上报分别统计，未填报企业仍在查询范围内。</p></div></div>
    <UiMessage v-if="error" :title="error" type="error" :closable="false" />
    <UiCard shadow="never" v-loading="busy">
      <el-form inline :disabled="busy" @submit.prevent="query()">
        <el-form-item label="调查期"><el-select v-if="auth.can('PROVINCE.PERIOD.READ')" v-model="periodCode" popper-class="survey-period-dropdown" style="width:230px" @change="query()"><el-option v-for="p in periods" :key="p.code" :label="p.label" :value="p.code" /></el-select><el-input v-else v-model="periodCode" maxlength="32" placeholder="输入调查期代码" /></el-form-item>
        <el-form-item label="所属市"><RegionPicker v-model="cityCode" any-level :select-level="2" /></el-form-item>
        <el-form-item label="备案情况"><el-select v-model="filingStatus" clearable style="width:140px"><el-option v-for="(label,key) in filingProgressLabels" :key="key" :label="label" :value="key" /></el-select></el-form-item>
        <el-form-item label="本期上报情况"><el-select v-model="reportStatus" clearable style="width:150px"><el-option v-for="(label,key) in reportFilterLabels" :key="key" :label="label" :value="key" /></el-select></el-form-item>
        <UiButton native-type="submit" type="primary" :disabled="!periodCode">查询</UiButton>
        <UiButton :disabled="!periodCode" @click="cityCode=null; filingOnly()">清除筛选</UiButton>
      </el-form>
      <template v-if="result">
        <div class="result-summary">
          <div><strong>查询结果</strong><p>{{ result.periodCode }} · {{ applied?.cityCode || '全省' }} · {{ applied?.filingStatus ? filingProgressLabels[applied.filingStatus] : '全部备案状态' }} · {{ applied?.reportStatus ? reportFilterLabels[applied.reportStatus] : '全部上报状态' }}</p></div>
          <strong>{{ result.summary.totalEnterprises }} 家企业</strong>
        </div>
        <CoverageMeter :counts="result.coverageSummary" />
        <div class="counts"><strong>备案</strong><UiButton v-for="(label,key) in filingProgressLabels" :key="key" :disabled="busy" @click="filingOnly(key)">{{ label }} {{ result.summary.filingCounts[key] ?? 0 }}</UiButton></div>
        <div class="counts"><strong>上报</strong><UiButton v-for="(label,key) in reportFilterLabels" :key="key" :disabled="busy" @click="reportOnly(key)">{{ label }} {{ reportFilterStates[key].reduce((n,s)=>n+(result?.summary.reportCounts[s]??0),0) }}</UiButton></div>
        <RemoteSortedTable :data="result.items" empty-text="暂无符合条件的企业" @sort-change="if (!busy && applied) { sort.setSort($event); page=1; query(false) }">
          <SortableTableColumn prop="enterpriseName" label="企业" min-width="160">
            <template #default="{ row }">
              <EnterpriseFilingLink :name="row.enterpriseName" :status="row.filingStatus"
                :enterprise-org-id="row.enterpriseOrgId" />
            </template>
          </SortableTableColumn>
          <SortableTableColumn prop="cityName" label="所属市" />
          <SortableTableColumn prop="filingStatus" :sort-labels="filingProgressLabels" label="备案情况" min-width="120"><template #default="{ row }"><UiTag :type="row.filingStatus === 'APPROVED' ? 'success' : row.filingStatus === 'RETURNED' ? 'warning' : 'info'">{{ filingProgressLabels[row.filingStatus as FilingProgressStatus] }}</UiTag></template></SortableTableColumn>
          <SortableTableColumn prop="periodCode" :sort-value="() => result?.periodCode" label="调查期"><template #default>{{ result.periodCode }}</template></SortableTableColumn>
          <SortableTableColumn prop="reportStatus" :sort-labels="reportProgressLabels" label="本期上报情况" min-width="150"><template #default="{ row }"><UiTag :type="row.reportStatus === 'APPROVED_PROVINCE' ? 'success' : row.reportStatus === 'VOIDED' ? 'danger' : reportFilterStates.RETURNED.includes(row.reportStatus) ? 'warning' : 'info'">{{ reportProgressLabels[row.reportStatus as keyof typeof reportProgressLabels] }}</UiTag></template></SortableTableColumn>
          <SortableTableColumn prop="coverageMode" :sort-value="row => row.eligible === false ? '不在应报范围' : row.coverageMode === 'REAL' ? '真实已报' : row.coverageMode === 'PROXY' ? '已代填' : row.coverageMode === 'NONE' ? '尚未覆盖' : null" label="本期覆盖" min-width="175"><template #default="{ row }">
            <span>{{ row.eligible === false ? '不在应报范围' : row.coverageMode === 'REAL' ? '真实已报' : row.coverageMode === 'PROXY' ? '已代填' : row.coverageMode === 'NONE' ? '尚未覆盖' : '—' }}</span>
            <p v-if="row.proxySource" class="muted">来源 {{ row.proxySource.sourcePeriodCode }} · {{ row.proxySource.periodEmploymentCount }} 人</p>
          </template></SortableTableColumn>
          <SortableTableColumn prop="lastSubmittedAt" label="最近提交（北京时间）" min-width="190"><template #default="{ row }">{{ formatBeijingTime(row.lastSubmittedAt) }}</template></SortableTableColumn>
        </RemoteSortedTable>
        <el-pagination :current-page="page" :total="result.total" :page-size="tablePageSize" :disabled="busy" layout="total,prev,pager,next" @update:current-page="page=$event; query(false)" />
      </template>
      <el-empty v-else-if="!busy && !error" description="暂无可选调查期" />
    </UiCard>
  </section>
</template>

<style scoped>
.result-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px 16px;
  margin: 4px 0 14px;
  padding: 14px 18px;
  border: 1px solid #e3e9ff;
  border-inline-start: 4px solid var(--accent);
  border-radius: 14px;
  background: linear-gradient(135deg, #f3f6ff, #fff 72%);
  box-shadow: 0 1px 2px rgb(15 23 42 / 3%);
}
.result-summary strong { font-size: 15px; font-weight: 750; }
.result-summary strong + strong { color: var(--accent); font-size: 17px; }
.result-summary p { margin: 3px 0 0; color: var(--muted); overflow-wrap: anywhere; }
.counts { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 12px 0; }
.counts > strong { margin-inline-end: 4px; color: var(--muted); font-size: 12.5px; }
.counts .ui-button { margin-left: 0; }
</style>
