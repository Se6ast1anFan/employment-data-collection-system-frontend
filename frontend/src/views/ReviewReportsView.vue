<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiMessage from '@/ui/UiMessage.vue'
import { tablePageSize } from '@/config/pagination'
import RemoteSortedTable from '@/components/RemoteSortedTable.vue'
import { createPagedTableSort } from '@/utils/pagedTableSort'
import SortableTableColumn from '@/components/SortableTableColumn.vue'
import { computed,onMounted,ref,watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage,ElMessageBox } from 'element-plus'
import { cityReviewPeriods, reviewProvider } from '@/services/review'
import { reportProvider } from '@/services/report'
import { orderedPeriods } from '@/utils/week6'
import type { SurveyPeriod } from '@/types/report'
import { useAuthStore } from '@/stores/auth'
import { ApiError } from '@/services/api'
import type { ReviewListItem,ReviewDetail } from '@/types/review'
import { reportStatusLabels } from '@/utils/review'
import { formLabels } from '@/utils/report'
import { formatBeijingTime } from '@/utils/filing'
import ReviewTimeline from '@/components/ReviewTimeline.vue'
import { useReportListHistory } from '@/utils/reportListHistory'
const route=useRoute();const auth=useAuthStore();const level=computed(()=>route.path.startsWith('/city')?'city':'province');const rows=ref<ReviewListItem[]>([]);const detail=ref<ReviewDetail|null>(null);const visible=ref(false);const busy=ref(false);const acting=ref(false);const error=ref('');const periodCode=ref('');const status=ref('');const page=ref(1);const total=ref(0);const returnVisible=ref(false);const comment=ref('');const commentError=ref('')
const periods = ref<SurveyPeriod[]>([])
const periodsBusy = ref(false)
const periodsError = ref('')
const canReadPeriods = computed(() => level.value === 'province' ? auth.can('PROVINCE.PERIOD.READ') : auth.can('CITY.REPORT.READ'))
let loadedLevel: typeof level.value | undefined
const restoreFilters = useReportListHistory(periodCode, status, page, () => /^\/(city|province)\/reports$/.test(route.path))

async function loadPeriods() {
  if (!canReadPeriods.value || periodsBusy.value || loadedLevel === level.value) return
  const requestedLevel = level.value
  periodsBusy.value = true
  periodsError.value = ''
  try {
    const response = await (requestedLevel === 'province' ? reportProvider.periods(auth.token!) : cityReviewPeriods(auth.token!))
    if (level.value === requestedLevel) {
      periods.value = orderedPeriods(response.data.items).reverse()
      loadedLevel = requestedLevel
    }
  }
  catch { periodsError.value = '读取调查期失败，可输入期次代码或重试。' }
  finally { periodsBusy.value = false }
}

const sort = createPagedTableSort()
let applied: { periodCode?: string; status?: string } = {}
let listRequest = 0
async function load(reuse = false) {
  const id = ++listRequest
  const filters = reuse ? applied : { periodCode: periodCode.value?.trim() || undefined, status: status.value || undefined }
  const reviewLevel = level.value
  const token = auth.token!
  busy.value = true; error.value = ''
  try {
    const data = await sort.read({ ...filters, page: page.value - 1, size: tablePageSize },
      async query => (await reviewProvider.list(reviewLevel, query, token)).data, reuse, reviewLevel)
    if (id !== listRequest) return
    applied = filters
    rows.value = data.items; total.value = data.total; page.value = data.page + 1
  } catch (e) { if (id === listRequest) error.value = (e as Error).message }
  finally { if (id === listRequest) busy.value = false }
}
async function open(id:string){detail.value=null;visible.value=true;busy.value=true;try{detail.value=(await reviewProvider.detail(level.value,id,auth.token!)).data}catch(e){visible.value=false;ElMessage.error((e as Error).message)}finally{busy.value=false}}
const canReview = (action: 'APPROVE' | 'RETURN') => auth.can(level.value.toUpperCase() + '.REPORT.' + action)
async function act(action:'approve'|'return'){if(!detail.value || !canReview(action === 'approve' ? 'APPROVE' : 'RETURN'))return;const d=detail.value;if(action==='approve'){try{await ElMessageBox.confirm('确认通过当前提交版本？','审核确认',{type:'warning'})}catch{return}}else if(comment.value.trim().length>500){commentError.value='备注最多500字';return}acting.value=true;try{await reviewProvider.act(level.value,d.reportId,action,{expectedVersion:d.currentVersion,submissionVersion:d.submissionVersion,...(action==='return'?{comment:comment.value.trim()||null}:{})},auth.token!);returnVisible.value=false;ElMessage.success(action==='approve'?'审核已通过':'报表已退回');await open(d.reportId);await load()}catch(e){if(e instanceof ApiError){commentError.value=e.fieldErrors.comment??'';if(e.status===409){returnVisible.value=false;await open(d.reportId);await load();ElMessage.warning('状态或版本已变化，已刷新，请重新确认');return}if(e.status===404){visible.value=false;await load()}}ElMessage.error((e as Error).message)}finally{acting.value=false}}
function reset(){periodCode.value='';status.value='';page.value=1;void load()}
function loadFromRoute() {
  visible.value = false
  const saved = restoreFilters()
  page.value = saved?.page ?? 1
  periodCode.value = saved?.period ?? (typeof route.query.periodCode === 'string' ? route.query.periodCode : '')
  const requested = saved?.status ?? route.query.status
  status.value = typeof requested === 'string' && Object.hasOwn(reportStatusLabels, requested) && requested !== 'DRAFT' ? requested : ''
  void load()
  void loadPeriods()
}
onMounted(loadFromRoute)
watch(() => route.fullPath, loadFromRoute)
</script>
<template><section><div class="page-heading"><div><h1>{{level==='city'?'市级辖区报表审核':'省级报表审核'}}</h1><p>默认显示本级待审，所有人数和表单来自最新提交快照。省级通过表示审核完成。</p></div><UiButton @click="load()">刷新</UiButton></div><UiMessage v-if="error" :title="error" type="error" :closable="false"/><UiCard shadow="never"><el-form inline><el-form-item label="调查期">
    <el-select v-if="canReadPeriods && !periodsError" v-model="periodCode" clearable filterable
      :loading="periodsBusy" value-on-clear="" placeholder="全部可见期次" popper-class="survey-period-dropdown" style="width:230px">
      <el-option v-if="periodCode && !periods.some(period => period.code === periodCode)" :value="periodCode" :label="periodCode" />
      <el-option v-for="period in periods" :key="period.code" :value="period.code" :label="period.label" />
    </el-select>
    <el-input v-else v-model="periodCode" placeholder="留空查询全部可见期次" maxlength="32"/>
  </el-form-item>
  <el-form-item v-if="canReadPeriods && periodsError"><UiButton link type="primary" :title="periodsError" @click="loadPeriods">重试读取调查期</UiButton></el-form-item><el-form-item label="状态"><el-select v-model="status" clearable placeholder="本级待审" style="width:190px"><el-option v-for="(label,key) in reportStatusLabels" v-show="key!=='DRAFT'" :key="key" :value="key" :label="label"/></el-select></el-form-item><UiButton @click="page=1;load()">查询</UiButton><UiButton @click="reset">清除</UiButton></el-form><RemoteSortedTable v-loading="busy" :data="rows" empty-text="暂无本辖区符合条件的报表" @sort-change="if (!busy) { sort.setSort($event); page=1; load(true) }"><SortableTableColumn prop="enterpriseName" label="企业" min-width="160"/><SortableTableColumn prop="regionName" label="地区"/><SortableTableColumn prop="periodLabel" label="调查期" min-width="140"/><SortableTableColumn prop="status" :sort-labels="reportStatusLabels" label="状态" min-width="130"><template #default="s">{{reportStatusLabels[s.row.status as keyof typeof reportStatusLabels]}}</template></SortableTableColumn><SortableTableColumn prop="baselineEmploymentCount" label="建档人数"/><SortableTableColumn prop="periodEmploymentCount" label="调查人数"/><SortableTableColumn prop="submissionVersion" label="提交版本"/><el-table-column label="操作"><template #default="s"><UiButton link type="primary" @click="open(s.row.reportId)">详情</UiButton></template></el-table-column></RemoteSortedTable><el-pagination v-if="total" :current-page="page" :disabled="busy" :total="total" :page-size="tablePageSize" layout="total,prev,pager,next" @update:current-page="page=$event; load(true)"/></UiCard><el-drawer v-model="visible" title="报表审核详情" size="min(900px,96vw)"><div v-loading="busy" v-if="detail"><h2>{{detail.enterpriseName}}</h2><p>{{detail.organizationCode||'—'}} · {{detail.cityName}} / {{detail.regionName}} · {{detail.periodLabel}}</p><p>{{reportStatusLabels[detail.status]}} · 当前版本 {{detail.currentVersion}} · 提交版本 {{detail.submissionVersion}}</p><p>提交时间 {{formatBeijingTime(detail.submittedAt)}}</p><UiMessage v-if="detail.latestReturn" :title="`${detail.latestReturn.level==='CITY'?'市级':'省级'}退回：${detail.latestReturn.comment||'未填写备注'} · ${formatBeijingTime(detail.latestReturn.reviewedAt)}`" type="warning" :closable="false"/><el-descriptions :column="1" border><el-descriptions-item v-for="(label,key) in formLabels" :key="key" :label="label">{{detail.form[key]??'—'}}</el-descriptions-item></el-descriptions><div v-if="detail.canReview" class="form-actions"><UiButton v-if="canReview('RETURN')" type="danger" :disabled="acting||busy" @click="comment='';commentError='';returnVisible=true">退回</UiButton><UiButton v-if="canReview('APPROVE')" type="primary" :disabled="acting||busy" @click="act('approve')">通过</UiButton></div><p v-if="level==='province'&&detail.status==='APPROVED_PROVINCE'&&auth.can('PROVINCE.DATA.READ')"><router-link :to="'/province/data/reports/'+detail.reportId">修订有效值 / 作废与追溯</router-link></p><h3>审核时间线</h3><ReviewTimeline :events="detail.reviewEvents"/><h3>全部提交快照</h3><el-collapse><el-collapse-item v-for="s in detail.snapshots" :key="s.submissionVersion" :title="`提交版本 ${s.submissionVersion} · ${formatBeijingTime(s.submittedAt)}`"><p v-if="s.baselineSourcePeriodCode">建档来源 {{ s.baselineSourcePeriodCode }} · 来源报表 {{ s.baselineSourceReportId ?? '—' }}</p><p>提交人 {{s.submittedBy}} · 备案 {{s.filingId??'旧版本未记录'}} / {{s.filingVersion??'—'}}</p><el-descriptions :column="1" border><el-descriptions-item v-for="(label,key) in formLabels" :key="key" :label="label">{{s.form[key]??'—'}}</el-descriptions-item></el-descriptions></el-collapse-item></el-collapse></div></el-drawer><el-dialog v-if="canReview('RETURN')" v-model="returnVisible" title="退回企业修改" width="min(520px,94vw)"><el-form label-position="top"><el-form-item label="退回备注（选填）" :error="commentError"><el-input v-model="comment" type="textarea" maxlength="500" show-word-limit :rows="4"/></el-form-item></el-form><template #footer><UiButton @click="returnVisible=false">取消</UiButton><UiButton type="danger" :loading="acting" @click="act('return')">确认退回</UiButton></template></el-dialog></section></template>
