<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiMessage from '@/ui/UiMessage.vue'
import { tablePageSize } from '@/config/pagination'
import RemoteSortedTable from '@/components/RemoteSortedTable.vue'
import { createPagedTableSort } from '@/utils/pagedTableSort'
import SortableTableColumn from '@/components/SortableTableColumn.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { reportProvider } from '@/services/report'
import { ApiError } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { orderedPeriods } from '@/utils/week6'
import type { EnterprisePeriod, ReportView, ReportOptions, ReportForm, ReportListItem, ReportHistory } from '@/types/report'
import { emptyReport, normalizeReport, validateReport, formLabels, windowLabels, blockedLabels } from '@/utils/report'
import ReviewTimeline from '@/components/ReviewTimeline.vue'
import { reportStatusLabels } from '@/utils/review'
import { formatBeijingTime } from '@/utils/filing'
import { hasRollingBaseline, displayBaseline, baselineLabels } from '@/utils/revision'
import { useReportListHistory } from '@/utils/reportListHistory'
const route=useRoute();const auth=useAuthStore();const historyMode=computed(()=>route.path.endsWith('/history'));const periods=ref<EnterprisePeriod[]>([]);const options=ref<ReportOptions>({reductionTypes:[],reasons:[]});const view=ref<ReportView|null>(null);const form=reactive<ReportForm>(emptyReport());const code=ref('');const busy=ref(false);const errors=ref<Record<string,string>>({});const readonly=ref(false);const rows=ref<ReportListItem[]>([]);const total=ref(0);const page=ref(1);const status=ref('');const history=ref<ReportHistory|null>(null)
const recentPeriods = computed(() => orderedPeriods(periods.value).reverse())
const rolling = computed(() => hasRollingBaseline(view.value))
const baseline = computed(() => rolling.value && view.value ? displayBaseline(view.value, form) : form.baselineEmploymentCount)
const reduced = computed(() => baseline.value != null && form.periodEmploymentCount != null && form.periodEmploymentCount < baseline.value)
const reasonOptions=computed(()=>options.value.reasons.filter(r=>r.parentTypeCode===form.reductionTypeCode).flatMap(r=>[{code:r.code,name:r.name},...r.children.map(c=>({code:c.code,name:r.name+' / '+c.name}))]))
const canSave = computed(() => auth.can('ENTERPRISE.REPORT.DRAFT_SAVE'))
const canSubmit = computed(() => auth.can('ENTERPRISE.REPORT.SUBMIT'))
const editable=computed(()=>!readonly.value&&!view.value?.voided&&!!view.value?.canWrite)
const errorText=ref('')
const restoreFilters = useReportListHistory(code, status, page, () => historyMode.value)
function restoreList() {
  const saved = restoreFilters()
  code.value = saved?.period ?? ''
  status.value = saved?.status ?? ''
  page.value = saved?.page ?? 1
}
async function attempt(fn: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  errorText.value = ''
  try { await fn() }
  catch (e) {
    errorText.value = (e as Error).message
    ElMessage.error(errorText.value)
    if (e instanceof ApiError) {
      errors.value = e.fieldErrors
      if (e.status === 409 && code.value) {
        try { await read(code.value, readonly.value); ElMessage.warning('状态或版本已变化，请重新确认最新数据') }
        catch { errorText.value += '。重新读取失败，请刷新报表。' }
      }
    }
  } finally { busy.value = false }
}
const sort = createPagedTableSort()
let applied: { periodCode?: string; status?: string } = {}
async function list(reuse = false) {
  const filters = reuse ? applied : { periodCode: code.value || undefined, status: status.value || undefined }
  const token = auth.token!
  const data = await sort.read({ ...filters, page: page.value - 1, size: tablePageSize },
    async query => (await reportProvider.list(query, token)).data, reuse)
  applied = filters
  rows.value = data.items; total.value = data.total; page.value = data.page + 1
}
async function read(c:string,ro=false){view.value=null;history.value=null;readonly.value=ro;code.value=c;errors.value={};if(!c)return;const r=(await reportProvider.get(c,auth.token!)).data;view.value=r;Object.assign(form,emptyReport(),r.form??{});if(r.baselineLocked)form.baselineEmploymentCount=r.lockedBaselineEmploymentCount;if(ro||r.submissionVersion>0)history.value=(await reportProvider.history(c,auth.token!)).data}
function checkedForm(submitting: boolean) {
  const fields = normalizeReport({ ...form, baselineEmploymentCount: baseline.value })
  errors.value = validateReport(fields, options.value, submitting, rolling.value ? null : view.value?.lockedBaselineEmploymentCount ?? null)
  // 新服务允许空报表的来源字段暂为空。先保存，再用返回的建档值检查提交条件。
  if (rolling.value && baseline.value == null) delete errors.value.baselineEmploymentCount
  if (rolling.value && fields.periodEmploymentCount == null) errors.value.periodEmploymentCount = '请填写调查期就业人数'
  return Object.keys(errors.value).length ? null : fields
}
async function persist(fields: ReportForm) {
  const current = view.value!
  const saved = (await reportProvider.save(code.value, {
    ...fields,
    baselineEmploymentCount: rolling.value ? null : fields.baselineEmploymentCount,
    expectedVersion: current.currentVersion,
  }, auth.token!)).data
  view.value = hasRollingBaseline(current) ? { ...current, ...saved } : saved
  Object.assign(form, emptyReport(), view.value.form)
}
async function save() {
  if (!editable.value || !canSave.value) return
  const fields = checkedForm(false)
  if (!fields) return
  await persist(fields)
  ElMessage.success('草稿已保存，尚未上报')
}
async function submit() {
  if (!editable.value || busy.value || !canSubmit.value || (!canSave.value && !view.value?.currentVersion)) return
  const fields = checkedForm(true)
  if (!fields) return
  try { await ElMessageBox.confirm(canSave.value ? '确认保存整份资料并提交至市级待审？' : '确认提交已保存的资料至市级待审？', '确认提交', {type:'warning'}) }
  catch { return }
  await attempt(async () => {
    if (canSave.value) await persist(fields)
    if (rolling.value && baseline.value == null) {
      await read(code.value)
      if (baseline.value == null) {
        errorText.value = '草稿已保存，服务端尚未返回建档人数，请重新读取后再提交。'
        return
      }
    }
    if (!checkedForm(true)) return
    const submitted = (await reportProvider.submit(code.value, view.value!.currentVersion, auth.token!)).data
    view.value = { ...view.value!, ...submitted, canWrite: false, blockedReason: 'ALREADY_SUBMITTED' }
    ElMessage.success('已提交，待市级审核')
    await read(code.value)
    periods.value = (await reportProvider.enterprisePeriods(auth.token!)).data.items
  })
}
function clearReasons(){for(const k of ['primaryReasonCode','primaryReasonDetail','secondaryReasonCode','secondaryReasonDetail','tertiaryReasonCode','tertiaryReasonDetail'] as const)form[k]=null}
onMounted(()=>attempt(async()=>{const [p,o]=await Promise.all([reportProvider.enterprisePeriods(auth.token!),reportProvider.options(auth.token!)]);periods.value=p.data.items;options.value=o.data;if (historyMode.value) { restoreList(); await list() }
  else if (typeof route.query.periodCode === 'string') await read(route.query.periodCode)
}))
watch(() => route.fullPath, () => {
  view.value = null
  restoreList()
  errors.value = {}
  if (historyMode.value) void attempt(list)
  else if (typeof route.query.periodCode === 'string') void attempt(() => read(route.query.periodCode as string))
})
</script>
<template><section><div class="page-heading"><div><h1>{{historyMode?'历史数据查询':'就业数据填报'}}</h1><p>北京时间显示。减员与本表建档期比较，提交后待市级审核。</p></div><router-link to="/enterprise/report/batch">待上报报表与批量提交</router-link></div><UiMessage v-if="errorText" :title="errorText" type="error" :closable="false"/><UiCard v-loading="busy" shadow="never"><el-form inline><el-form-item label="调查期"><el-select v-model="code" popper-class="survey-period-dropdown" clearable :disabled="busy" style="width: min(360px,70vw)" placeholder="请选择调查期" @change="historyMode?(view=null):attempt(()=>read(code))"><el-option v-for="p in recentPeriods" :key="p.code" :label="p.label+' · '+windowLabels[p.windowStatus]" :value="p.code"/></el-select></el-form-item><template v-if="historyMode"><el-form-item label="状态"><el-select v-model="status" clearable style="width:180px"><el-option v-for="(label,key) in reportStatusLabels" :key="key" :label="label" :value="key"/></el-select></el-form-item><UiButton @click="page=1;attempt(list)">查询</UiButton><UiButton @click="code='';status='';page=1;view=null;attempt(list)">清除</UiButton></template></el-form>
<template v-if="!historyMode&&!view"><el-empty description="请选择调查期；备案与开放状态由服务器判断"/><p v-for="p in periods" :key="p.code">{{p.label}}：{{p.blockedReason?blockedLabels[p.blockedReason]:'可填写'}}；窗口 {{formatBeijingTime(p.openAt)}} 至 {{formatBeijingTime(p.closeAt)}}</p></template>
<template v-if="historyMode"><RemoteSortedTable v-loading="busy" :data="rows" empty-text="暂无本企业历史记录" @sort-change="if (!busy) { sort.setSort($event); page=1; attempt(() => list(true)) }"><SortableTableColumn prop="periodLabel" label="调查期"/><SortableTableColumn prop="status" :sort-labels="reportStatusLabels" :sort-value="row => row.voided ? '已作废' : row.status" label="状态"><template #default="s">{{reportStatusLabels[s.row.status as keyof typeof reportStatusLabels]}}{{s.row.voided?'（已作废）':''}}</template></SortableTableColumn><SortableTableColumn prop="currentVersion" label="当前版本"/><SortableTableColumn prop="submittedAt" label="提交时间"><template #default="s">{{formatBeijingTime(s.row.submittedAt)}}</template></SortableTableColumn><el-table-column label="操作"><template #default="s"><UiButton @click="attempt(()=>read(s.row.periodCode,true))">只读详情</UiButton><UiButton v-if="(canSave || canSubmit) && (s.row.status==='RETURNED_CITY'||s.row.status==='RETURNED_PROVINCE')" @click="attempt(()=>read(s.row.periodCode,false))">修改重报</UiButton></template></el-table-column></RemoteSortedTable><el-pagination v-if="total" :current-page="page" :disabled="busy" :page-size="tablePageSize" :total="total" layout="total,prev,pager,next" @update:current-page="page=$event; attempt(() => list(true))"/></template>
<template v-if="view"><UiMessage v-if="view.voided" :title="'本报表已作废 · '+formatBeijingTime(view.voidedAt)+'；历史快照保留，只读'" type="warning" :closable="false"/><h2>{{view.periodCode}} · {{view.status?reportStatusLabels[view.status]:'未填报'}}</h2><UiMessage v-if="view.latestReturn" :title="`${view.latestReturn.level==='CITY'?'市级':'省级'}退回 · ${view.latestReturn.comment||'未填写备注'} · ${formatBeijingTime(view.latestReturn.reviewedAt)}`" type="warning" :closable="false"/><p v-if="view.latestReturn">原报表退回后允许修改重报，重新提交仍须从市级审核开始。</p><UiMessage :title="view.blockedReason?blockedLabels[view.blockedReason]:'可保存草稿或确认提交'" :type="view.canWrite?'info':'warning'" :closable="false"/><p>当前版本 {{view.currentVersion}} · 提交版本 {{view.submissionVersion}} · 提交时间 {{formatBeijingTime(view.submittedAt)}}</p><el-form label-position="top" :disabled="!editable||busy||!canSave"><div class="report-grid"><el-form-item v-for="key in (['baselineEmploymentCount','periodEmploymentCount'] as const)" :key="key" :label="formLabels[key]" :error="errors[key]" required><el-input-number v-if="key==='baselineEmploymentCount'&&rolling" :model-value="baseline" disabled :controls="false"/><el-input-number v-else v-model="form[key]" :min="0" :max="2147483647" :precision="0" :disabled="!editable||(key==='baselineEmploymentCount'&&view.baselineLocked)"/></el-form-item></div><p v-if="rolling">本调查期 {{ view.periodCode }} · 建档来源 {{ view.baselineSourcePeriodCode ?? '—' }} · {{ view.baselineSourceKind ? baselineLabels[view.baselineSourceKind] : '由服务端计算' }}</p><p v-else-if="view.baselineLocked">此报表使用旧版接口返回的建档值。</p><el-form-item :label="formLabels.otherReason" :error="errors.otherReason" required><el-input v-model="form.otherReason" type="textarea" maxlength="500" show-word-limit/></el-form-item><template v-if="reduced"><el-form-item :label="formLabels.reductionTypeCode" :error="errors.reductionTypeCode" required><el-select v-model="form.reductionTypeCode" clearable @change="clearReasons"><el-option v-for="o in options.reductionTypes" :key="o.code" :label="o.name" :value="o.code"/></el-select></el-form-item><template v-for="prefix in (['primary','secondary','tertiary'] as const)" :key="prefix"><el-form-item :label="formLabels[`${prefix}ReasonCode`]" :error="errors[`${prefix}ReasonCode`]" :required="prefix==='primary'"><el-select v-model="form[`${prefix}ReasonCode`]" clearable><el-option v-for="r in reasonOptions" :key="r.code" :label="r.name" :value="r.code"/></el-select></el-form-item><el-form-item :label="formLabels[`${prefix}ReasonDetail`]" :error="errors[`${prefix}ReasonDetail`]" :required="prefix==='primary'"><el-input v-model="form[`${prefix}ReasonDetail`]" type="textarea" maxlength="500" show-word-limit/></el-form-item></template></template><p v-else>人数未减少时，所有减少原因字段均以 null 保存。</p></el-form><div v-if="!readonly" class="form-actions"><UiButton v-if="canSave" :disabled="!editable" :loading="busy" @click="attempt(save)">保存草稿</UiButton><UiButton v-if="canSubmit" type="primary" :disabled="!editable || (!canSave && !view.currentVersion)" :loading="busy" @click="submit">{{view.latestReturn?'修改并重新提交':'确认并提交'}}</UiButton><UiButton @click="attempt(()=>read(code))">重新读取</UiButton></div><template v-if="history"><h3>审核时间线</h3><ReviewTimeline :events="history.reviewEvents??[]"/><h3>不可变提交快照</h3><el-empty v-if="!history.snapshots.length" description="草稿尚无提交快照"/><el-descriptions v-for="s in history.snapshots" :key="s.submissionVersion" :column="1" border><el-descriptions-item label="提交版本">{{s.submissionVersion}} · {{formatBeijingTime(s.submittedAt)}} · 提交人 {{s.submittedBy}}</el-descriptions-item><el-descriptions-item v-if="s.baselineSourcePeriodCode" label="建档来源期">{{ s.baselineSourcePeriodCode }} · 来源报表 {{ s.baselineSourceReportId ?? '—' }}</el-descriptions-item><el-descriptions-item v-for="(label,k) in formLabels" :key="k" :label="label">{{s.form[k]??'—'}}</el-descriptions-item></el-descriptions></template></template></UiCard></section></template>
<style scoped>.report-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px}.el-form{margin-top:20px}.el-select{width:100%}</style>
