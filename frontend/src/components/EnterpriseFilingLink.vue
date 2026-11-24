<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { findApprovedFilingId } from '@/services/filing'
import { useAuthStore } from '@/stores/auth'
import type { FilingProgressStatus } from '@/types/revision'

const props = defineProps<{
  name: string
  status?: FilingProgressStatus | null
  enterpriseOrgId?: string
  accountId?: string
  filingId?: string | null
}>()

const auth = useAuthStore()
const router = useRouter()
const lookingUp = ref(false)

async function checkFiling() {
  if (props.status !== undefined || !props.enterpriseOrgId) {
    ElMessage.info('该企业尚未完成备案')
    return
  }
  const orgId = props.enterpriseOrgId
  const origin = router.currentRoute.value
  lookingUp.value = true
  try {
    const filingId = await findApprovedFilingId(orgId, auth.token!)
    if (router.currentRoute.value !== origin) return
    if (!filingId) ElMessage.info('该企业尚未完成备案')
    else await router.push({ path: '/province/filings', query: { tab: 'approved', enterpriseOrgId: orgId, filingId } })
  } catch (error) {
    if (router.currentRoute.value === origin) ElMessage.error(error instanceof Error ? error.message : '暂时无法查询备案')
  } finally {
    lookingUp.value = false
  }
}
</script>

<template>
  <span v-if="!auth.can('PROVINCE.FILING.READ')">{{ name }}</span>
  <RouterLink v-else-if="status === 'APPROVED'" :to="{
    path: '/province/filings', query: { tab: 'approved', enterpriseOrgId, accountId, filingId: filingId || undefined },
  }">{{ name }}</RouterLink>
  <button v-else type="button" class="filing-link" :disabled="lookingUp" @click="checkFiling">{{ name }}</button>
</template>

<style scoped>
.filing-link {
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
.filing-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
