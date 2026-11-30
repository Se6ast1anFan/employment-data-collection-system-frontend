<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiMessage from '@/ui/UiMessage.vue'
import UiTag from '@/ui/UiTag.vue'
import LocalPagedTable from '@/components/LocalPagedTable.vue'
import { tablePageSize } from '@/config/pagination'
import RemoteSortedTable from '@/components/RemoteSortedTable.vue'
import { createPagedTableSort } from '@/utils/pagedTableSort'
import SortableTableColumn from '@/components/SortableTableColumn.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'

import ProfileSnapshot from '@/components/ProfileSnapshot.vue'
import RegionPicker from '@/components/RegionPicker.vue'
import { ApiError } from '@/services/api'
import { getAdmin } from '@/services/admin'
import { filingProvider, findApprovedFilingId } from '@/services/filing'
import { useAuthStore } from '@/stores/auth'
import type { FilingDetailData, FilingListData, FilingListQuery, FilingVersionData, Period } from '@/types/filing'
import { filingResultLabels, filingStatusLabels, formatBeijingTime, formatRegion } from '@/utils/filing'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const loading = ref(false)
const detailLoading = ref(false)
const reviewing = ref(false)
const exporting = ref(false)
const data = ref<FilingListData | null>(null)
const periods = ref<Period[]>([])
const detail = ref<FilingDetailData | null>(null)
const detailVisible = ref(false)
const snapshot = ref<FilingVersionData | null>(null)
const snapshotVisible = ref(false)
const returnVisible = ref(false)
const returnReason = ref('')
const returnError = ref('')
let detailRequest = 0
const filters = reactive({
  status: (route.query.tab === 'approved' ? 'APPROVED' : 'PENDING') as 'PENDING' | 'APPROVED', regionCode: null as string | null,
  periodCode: null as string | null, page: 0, size: tablePageSize,
})
const currentPage = computed({
  get: () => filters.page + 1,
  set: (value: number) => { filters.page = value - 1 },
})

const sort = createPagedTableSort()
let applied: Omit<FilingListQuery, 'page' | 'size'> | undefined
let listRequest = 0
async function load(reuse = false) {
  const id = ++listRequest
  loading.value = true
  try {
    const conditions = reuse && applied ? applied : {
      status: filters.status, regionCode: filters.regionCode || undefined,
      ...(filters.status === 'APPROVED' && filters.periodCode ? { periodCode: filters.periodCode } : {}),
    }
    const token = auth.token!
    const result = await sort.read({ ...conditions, page: filters.page, size: filters.size },
      async query => (await filingProvider.listFilings(query, token)).data, reuse)
    if (id !== listRequest) return
    applied = conditions
    data.value = result
    filters.page = result.page
  } catch (error) { if (id === listRequest) ElMessage.error(error instanceof Error ? error.message : '备案列表加载失败') }
  finally { if (id === listRequest) loading.value = false }
}

async function loadPeriods() {
  try { periods.value = (await filingProvider.getPeriods(auth.token!)).data }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : '调查期加载失败') }
}

async function openDetail(filingId?: string, linked?: { orgId?: string; accountId?: string }) {
  const request = ++detailRequest
  const token = auth.token!
  detailVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    let orgId = linked?.orgId
    if (!filingId && !orgId && linked?.accountId) {
      if (!auth.can('PROVINCE.USER.READ')) throw new Error('当前账号无法通过账号编号定位备案，请在已备案列表中查询。')
      const { data: user } = await (await getAdmin()).user(linked.accountId, token)
      if (user.roleCode === 'ENTERPRISE') orgId = user.org.id
    }
    const id = filingId ?? (orgId ? await findApprovedFilingId(orgId, token) : undefined)
    if (request !== detailRequest) return
    if (!id) {
      ElMessage.info('该企业尚未完成备案')
      detailVisible.value = false
      return
    }
    const { data: result } = await filingProvider.getProvinceFiling(id, token)
    if (request !== detailRequest) return
    if (linked && (result.status !== 'APPROVED' || (orgId && result.orgId !== orgId))) {
      ElMessage.info('该企业当前没有可查看的已备案详情')
      detailVisible.value = false
      return
    }
    detail.value = result
  } catch (error) {
    if (request !== detailRequest) return
    detailVisible.value = false
    ElMessage.error(error instanceof Error ? error.message : '备案详情加载失败')
  } finally {
    if (request === detailRequest) detailLoading.value = false
  }
}

function closeDetail() {
  ++detailRequest
  detailLoading.value = false
  if (route.path !== '/province/filings' || route.query.tab !== 'approved') return
  if (route.query.filingId || route.query.enterpriseOrgId || route.query.accountId) {
    void router.replace({ query: { ...route.query, filingId: undefined, enterpriseOrgId: undefined, accountId: undefined } })
  }
}

async function showVersion(version: number) {
  if (!detail.value) return
  try {
    snapshot.value = (await filingProvider.getProvinceVersion(detail.value.filingId, version, auth.token!)).data
    snapshotVisible.value = true
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '历史版本加载失败') }
}

async function refreshAfterConflict(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 409) return false
  ElMessage.warning('备案状态或版本已变化，已为你刷新最新数据')
  if (detail.value) await openDetail(detail.value.filingId)
  await load()
  return true
}

async function approve() {
  if (!detail.value) return
  try { await ElMessageBox.confirm('确认通过当前版本备案吗？通过后本周不可修改。', '通过备案', { type: 'warning' }) }
  catch { return }
  reviewing.value = true
  try {
    await filingProvider.approve(detail.value.filingId, { expectedVersion: detail.value.currentVersion }, auth.token!)
    ElMessage.success('备案已通过')
    detailVisible.value = false
    await load()
  } catch (error) {
    if (!(await refreshAfterConflict(error))) ElMessage.error(error instanceof Error ? error.message : '审核失败')
  } finally { reviewing.value = false }
}

function openReturn() {
  returnReason.value = ''
  returnError.value = ''
  returnVisible.value = true
}

async function confirmReturn() {
  if (!detail.value) return
  const reason = returnReason.value.trim()
  if (!reason || reason.length > 500) { returnError.value = '请输入 1 至 500 字退回理由'; return }
  reviewing.value = true
  try {
    await filingProvider.returnFiling(detail.value.filingId, { expectedVersion: detail.value.currentVersion, reason }, auth.token!)
    ElMessage.success('备案已退回企业修改')
    returnVisible.value = false
    detailVisible.value = false
    await load()
  } catch (error) {
    if (error instanceof ApiError && error.fieldErrors.reason) returnError.value = error.fieldErrors.reason
    if (!(await refreshAfterConflict(error))) ElMessage.error(error instanceof Error ? error.message : '退回失败')
  } finally { reviewing.value = false }
}

function resetFilters() {
  filters.regionCode = null
  filters.periodCode = null
  filters.page = 0
  void load()
}

async function exportExcel() {
  exporting.value = true
  try {
    const file = await filingProvider.exportFilings({
      regionCode: filters.regionCode || undefined, periodCode: filters.periodCode || undefined,
    }, auth.token!)
    const url = URL.createObjectURL(file.blob)
    const anchor = document.createElement('a')
    anchor.href = url; anchor.download = file.fileName; anchor.click()
    URL.revokeObjectURL(url)
    ElMessage.success('Excel 下载已开始')
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '导出失败') }
  finally { exporting.value = false }
}

watch(() => filters.status, () => {
  filters.page = 0
  if (filters.status === 'PENDING') filters.periodCode = null
  void load()
})

watch(() => [route.query.tab, route.query.filingId, route.query.enterpriseOrgId, route.query.accountId] as const,
  ([tab, filingId, orgId, accountId]) => {
    if (tab !== 'approved') return
    filters.status = 'APPROVED'
    if ([filingId, orgId, accountId].some(value => typeof value === 'string' && value)) {
      void openDetail(typeof filingId === 'string' && filingId ? filingId : undefined, {
        orgId: typeof orgId === 'string' ? orgId : undefined,
        accountId: typeof accountId === 'string' ? accountId : undefined,
      })
    }
  }, { immediate: true })

onMounted(() => { void Promise.all([load(), loadPeriods()]) })
</script>

<template>
  <section>
    <div class="page-heading"><div><p class="eyebrow">第二周企业备案</p><h1>省级备案管理</h1><p>处理待审备案，查询并导出已备案企业。</p></div><UiButton @click="load()">刷新</UiButton></div>
    <UiCard shadow="never" class="business-card">
      <el-tabs v-model="filters.status">
        <el-tab-pane label="待审核" name="PENDING" />
        <el-tab-pane label="已备案" name="APPROVED" />
      </el-tabs>
      <el-form class="admin-filters" label-position="top" @submit.prevent="filters.page=0; load()">
        <el-form-item label="所属地区">
          <RegionPicker v-model="filters.regionCode" any-level placeholder="选择市州或区县" />
        </el-form-item>
        <el-form-item v-if="filters.status === 'APPROVED'" label="调查期">
          <el-select v-model="filters.periodCode" clearable placeholder="全部期次">
            <el-option v-for="item in periods" :key="item.code" :label="item.label" :value="item.code" />
          </el-select>
        </el-form-item>
        <div class="admin-filter-actions">
          <UiButton type="primary" native-type="submit">查询</UiButton>
          <UiButton @click="resetFilters">清除</UiButton>
          <UiButton v-if="filters.status === 'APPROVED' && auth.can('PROVINCE.DATA.EXPORT')" :loading="exporting" @click="exportExcel">导出 Excel</UiButton>
        </div>
      </el-form>
      <UiMessage v-if="filters.status === 'APPROVED'" title="调查期仅用于“截至期末已备案”筛选，不表示企业参与该期报送。" type="info" :closable="false" />
      <RemoteSortedTable v-loading="loading" :data="data?.items" empty-text="暂无符合条件的备案记录" @sort-change="if (!loading) { sort.setSort($event); filters.page=0; load(true) }">
        <SortableTableColumn prop="enterpriseName" label="企业名称" min-width="180" />
        <SortableTableColumn prop="organizationCode" label="组织机构代码" width="150" />
        <SortableTableColumn prop="region" :sort-value="row => formatRegion(row.region)" label="所属地区" min-width="180"><template #default="scope">{{ formatRegion(scope.row.region) }}</template></SortableTableColumn>
        <SortableTableColumn prop="currentVersion" label="版本" width="80"><template #default="scope">v{{ scope.row.currentVersion }}</template></SortableTableColumn>
        <SortableTableColumn prop="submittedAt" label="提交时间" width="180"><template #default="scope">{{ formatBeijingTime(scope.row.submittedAt) }}</template></SortableTableColumn>
        <SortableTableColumn prop="reviewedAt" v-if="filters.status === 'APPROVED'" label="通过时间" width="180"><template #default="scope">{{ formatBeijingTime(scope.row.reviewedAt) }}</template></SortableTableColumn>
        <el-table-column label="操作" width="100" fixed="right"><template #default="scope"><UiButton link type="primary" @click="openDetail(scope.row.filingId)">查看详情</UiButton></template></el-table-column>
      </RemoteSortedTable>
      <el-pagination v-if="(data?.total ?? 0) > 0" :current-page="currentPage" :disabled="loading" :page-size="filters.size" :total="data?.total" layout="total, prev, pager, next" @update:current-page="currentPage=$event; load(true)" />
    </UiCard>

    <el-drawer v-model="detailVisible" title="备案详情" size="min(880px, 94vw)" @close="closeDetail">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="1" border class="detail-summary">
          <el-descriptions-item label="状态"><UiTag>{{ filingStatusLabels[detail.status] }}</UiTag></el-descriptions-item>
          <el-descriptions-item label="当前版本">v{{ detail.currentVersion }}</el-descriptions-item>
          <el-descriptions-item label="提交时间">{{ formatBeijingTime(detail.submittedAt) }}</el-descriptions-item>
          <el-descriptions-item label="审核时间">{{ formatBeijingTime(detail.reviewedAt) }}</el-descriptions-item>
          <el-descriptions-item label="退回理由">{{ detail.returnReason || '—' }}</el-descriptions-item>
        </el-descriptions>
        <ProfileSnapshot v-if="detail" :profile="detail.profile" :region="detail.region" :labels="detail.profileLabels" />
        <h3 v-if="detail">审核历史</h3>
        <LocalPagedTable v-if="detail" :data="detail.history" size="small">
          <SortableTableColumn prop="version" label="版本" width="70" />
          <SortableTableColumn prop="result" :sort-labels="filingResultLabels" label="结果" width="100"><template #default="scope">{{ filingResultLabels[scope.row.result as keyof typeof filingResultLabels] }}</template></SortableTableColumn>
          <SortableTableColumn prop="submittedAt" label="提交时间"><template #default="scope">{{ formatBeijingTime(scope.row.submittedAt) }}</template></SortableTableColumn>
          <SortableTableColumn prop="reason" label="退回理由" show-overflow-tooltip />
          <el-table-column label="操作" width="90"><template #default="scope"><UiButton link type="primary" @click="showVersion(scope.row.version)">快照</UiButton></template></el-table-column>
        </LocalPagedTable>
        <div v-if="detail?.status === 'PENDING'" class="form-actions"><UiButton v-if="auth.can('PROVINCE.FILING.RETURN')" type="danger" plain :loading="reviewing" @click="openReturn">退回</UiButton><UiButton v-if="auth.can('PROVINCE.FILING.APPROVE')" type="primary" :loading="reviewing" @click="approve">通过</UiButton></div>
      </div>
    </el-drawer>

    <el-dialog v-if="auth.can('PROVINCE.FILING.RETURN')" v-model="returnVisible" title="退回备案" width="min(560px, 92vw)"><el-form label-position="top"><el-form-item label="退回理由" required :error="returnError"><el-input v-model="returnReason" type="textarea" :rows="5" maxlength="500" show-word-limit /></el-form-item></el-form><template #footer><UiButton @click="returnVisible=false">取消</UiButton><UiButton type="danger" :loading="reviewing" @click="confirmReturn">确认退回</UiButton></template></el-dialog>
    <el-dialog v-model="snapshotVisible" :title="`备案历史版本 ${snapshot?.version ?? ''}`" width="min(900px, 92vw)"><ProfileSnapshot v-if="snapshot" :profile="snapshot.profile" :region="snapshot.region" :labels="snapshot.profileLabels" /><template #footer><UiButton @click="snapshotVisible=false">关闭</UiButton></template></el-dialog>
  </section>
</template>
