<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiMessage from '@/ui/UiMessage.vue'
import { tablePageSize } from '@/config/pagination'
import RemoteSortedTable from '@/components/RemoteSortedTable.vue'
import { createPagedTableSort } from '@/utils/pagedTableSort'
import SortableTableColumn from '@/components/SortableTableColumn.vue'
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import ReportReminder from '@/components/ReportReminder.vue'
import { noticeProvider, cityNoticeProvider } from '@/services/week6'
import { useAuthStore } from '@/stores/auth'
import { ApiError } from '@/services/api'
import { noticeErrors, codePointLength } from '@/utils/week6'
import { formatBeijingTime } from '@/utils/filing'
import type { NoticeDetail, NoticeSummary } from '@/types/week6'
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const role = auth.user?.roleCode
const can = (action: string) => !!role && auth.can(role + '.NOTICE.' + action)
const manager = role === 'PROVINCE' || role === 'CITY'
const reminderPeriod = computed(() => typeof route.query.reminderPeriod === 'string' ? route.query.reminderPeriod.trim() : undefined)
const api = role === 'CITY' ? cityNoticeProvider : noticeProvider
const levelLabel = (notice: NoticeSummary) => notice.publisherLevel === 'CITY' ? '市级' : '省级'
const ownLevel = (notice: NoticeSummary) => manager && (notice.publisherLevel ?? 'PROVINCE') === role
const rows=ref<NoticeSummary[]>([]),detail=ref<NoticeDetail|null>(null),page=ref(1),total=ref(0)
const busy=ref(false),error=ref(''),visible=ref(false),editor=ref(false),errors=ref<Record<string,string>>({})
const editId=ref<string|null>(null),editVersion=ref<number|null>(null),form=reactive({title:'',content:''})
const sort = createPagedTableSort()
async function load(reuse = false){
  rows.value=[]
  const token = auth.token!
  const r = await sort.read({ page: page.value - 1, size: tablePageSize },
    async query => (await api.list(query, token)).data, reuse)
  total.value=r.total
  const last=Math.max(1,Math.ceil(r.total/tablePageSize))
  if(page.value>last){page.value=last;return load(reuse)}
  rows.value=r.items
}
async function read(id:string){detail.value=null;detail.value=(await api.detail(id,auth.token!)).data;visible.value=true}
async function perform(fn:()=>Promise<void>,id?:string){
  if(busy.value)return
  busy.value=true;error.value=''
  try{await fn()}catch(e){
    error.value=(e as Error).message
    if(e instanceof ApiError){
      errors.value=e.fieldErrors
      if(e.status===404){editor.value=false;visible.value=false;detail.value=null;try{await load()}catch{/* 保留原错误 */}}
      if(e.status===409){
        editor.value=false
        error.value='通知状态或版本已变化，已读取最新数据，请重新确认'
        try{if(id)await read(id)}catch{
          visible.value=false;detail.value=null
          error.value='通知已删除或无法读取最新详情，已刷新列表'
        }
        // 详情可能已被另一位省级用户删除，仍需独立刷新列表。
        try{await load()}catch{error.value='通知状态已变化，最新列表读取失败，请刷新重试'}
        ElMessage.warning(error.value)
      }
    }
  }finally{busy.value=false}
}
function create(){editId.value=null;editVersion.value=null;form.title='';form.content='';errors.value={};editor.value=true}
async function edit(id:string){await perform(async()=>{await read(id);if(!detail.value || !ownLevel(detail.value) || !detail.value.canEdit)return;editId.value=id;editVersion.value=detail.value.currentVersion;form.title=detail.value.title;form.content=detail.value.content;errors.value={};editor.value=true},id)}
async function save(){
  if(!manager||!can(editId.value ? 'UPDATE' : 'CREATE')||busy.value)return
  errors.value=noticeErrors(form)
  if(Object.keys(errors.value).length)return
  const body={title:form.title.trim(),content:form.content.trim()}
  await perform(async()=>{
    const r=editId.value?await api.update(editId.value,{...body,expectedVersion:editVersion.value!},auth.token!):await api.create(body,auth.token!)
    editor.value=false;detail.value=r.data;visible.value=true;page.value=1;await load();ElMessage.success(editId.value?'通知已修改':'通知已发布')
  },editId.value??undefined)
}
async function remove(){
  const d=detail.value
  if(!d || !ownLevel(d) || !d.canDelete||!can('DELETE')||busy.value)return
  try{await ElMessageBox.confirm(`确认删除通知“${d.title}”？删除后将不再展示。`,'删除通知',{type:'warning',confirmButtonText:'确认删除'})}catch{return}
  await perform(async()=>{await api.delete(d.noticeId,d.currentVersion,auth.token!);visible.value=false;detail.value=null;await load();ElMessage.success('通知已删除')},d.noticeId)
}
function clearReminderLink() {
  if (!('reminderPeriod' in route.query)) return
  const query = { ...route.query }
  delete query.reminderPeriod
  void router.replace({ query })
}
async function reminderSent(message: string) {
  ElMessage.success(message)
  page.value = 1
  await perform(load)
}
onMounted(()=>perform(load))
</script>
<template>
<section>
  <div class="page-heading">
    <div><h1>{{manager?'通知管理':'通知浏览'}}</h1><p>{{role==='CITY'?'发布本市通知，也可浏览本省通知。':role==='PROVINCE'?'发布和管理本省通知。':'查看所属省和所属市发布的通知。'}}</p></div>
    <div class="heading-actions notice-heading-actions">
      <UiButton :disabled="busy" @click="perform(load)">刷新列表</UiButton>
      <ReportReminder v-if="role === 'PROVINCE' && can('CREATE')" :initial-period-code="reminderPeriod"
        :disabled="busy" @sent="reminderSent" @closed="clearReminderLink" />
      <UiButton v-if="can('CREATE')" type="primary" :disabled="busy" @click="create">发布通知</UiButton>
    </div>
  </div>
  <UiMessage v-if="error" :title="error" type="error" :closable="false"/>
  <UiCard shadow="never" v-loading="busy"><RemoteSortedTable :data="rows" empty-text="暂无可见通知" @sort-change="if (!busy) { sort.setSort($event); page=1; perform(() => load(true)) }"><SortableTableColumn prop="title" label="标题" min-width="220"/><SortableTableColumn prop="publisherLevel" :sort-value="row => levelLabel(row as NoticeSummary)" label="发布级别" width="100"><template #default="s">{{levelLabel(s.row as NoticeSummary)}}</template></SortableTableColumn><SortableTableColumn prop="publisherUnitName" label="发布单位" min-width="180"/><SortableTableColumn prop="publishedAt" label="发布时间（北京时间）" min-width="190"><template #default="s">{{formatBeijingTime(s.row.publishedAt)}}</template></SortableTableColumn><SortableTableColumn prop="updatedAt" label="修改时间" min-width="190"><template #default="s">{{formatBeijingTime(s.row.updatedAt)}}</template></SortableTableColumn><el-table-column label="操作" fixed="right" width="140"><template #default="s"><UiButton link type="primary" :disabled="busy" @click="perform(()=>read(s.row.noticeId),s.row.noticeId)">查看</UiButton><UiButton v-if="ownLevel(s.row)&&s.row.canEdit&&can('UPDATE')" link :disabled="busy" @click="edit(s.row.noticeId)">修改</UiButton></template></el-table-column></RemoteSortedTable><el-pagination :current-page="page" :disabled="busy" :total="total" :page-size="tablePageSize" layout="total,prev,pager,next" @update:current-page="page=$event; perform(() => load(true))"/></UiCard>
  <el-drawer v-model="visible" title="通知详情" size="min(800px,96vw)" :close-on-click-modal="!busy" :close-on-press-escape="!busy" :show-close="!busy"><template v-if="detail"><h2>{{detail.title}}</h2><p>{{levelLabel(detail)}} · {{detail.publisherUnitName}} · {{formatBeijingTime(detail.publishedAt)}}</p><p v-if="detail.updatedAt">修改于 {{formatBeijingTime(detail.updatedAt)}}</p><div class="notice-content">{{detail.content}}</div><div v-if="ownLevel(detail)" class="form-actions"><UiButton v-if="detail.canEdit && can('UPDATE')" :disabled="busy" @click="edit(detail.noticeId)">修改通知</UiButton><UiButton v-if="detail.canDelete && can('DELETE')" type="danger" :disabled="busy" @click="remove">删除通知</UiButton></div></template></el-drawer>
  <el-dialog v-model="editor" :title="editId?'修改通知':'发布通知'" width="min(700px,96vw)" :close-on-click-modal="!busy" :close-on-press-escape="!busy" :show-close="!busy"><el-form label-position="top" :disabled="busy"><el-form-item label="通知标题" required :error="errors.title"><el-input v-model="form.title" placeholder="标题必填，最多50字"/><span class="muted">{{codePointLength(form.title.trim())}} / 50 字</span></el-form-item><el-form-item label="通知正文" required :error="errors.content"><el-input v-model="form.content" type="textarea" :rows="10" placeholder="正文必填，最多2000字，支持换行"/><span class="muted">{{codePointLength(form.content.trim())}} / 2000 字</span></el-form-item></el-form><p>按字符计数，首尾空白不计入；正文以纯文本展示。</p><template #footer><UiButton :disabled="busy" @click="editor=false">取消</UiButton><UiButton type="primary" :loading="busy" @click="save">{{editId?'保存修改':'确认发布'}}</UiButton></template></el-dialog>
</section>
</template>
<style scoped>
.notice-heading-actions :deep(.ui-button + .ui-button) { margin-inline-start: 0; }
.notice-content {
  margin-top: 18px;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: linear-gradient(180deg, #fbfcff, #fff);
  color: var(--ink-2);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.9;
}
h2 { overflow-wrap: anywhere; }
</style>
