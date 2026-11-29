<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import { computed } from 'vue'
import { ArrowLeft } from '@element-plus/icons-vue'
import { useRoute, useRouter } from 'vue-router'
import { landingPath, pagePermissions } from '@/config/navigation'
import { canAccess } from '@/router/access'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const backPath = computed(() => {
  const current = route.fullPath
  const role = auth.user?.roleCode
  if (!role) return false
  const previous = router.options.history.state.back
  if (typeof previous !== 'string' || previous === current || !previous.startsWith('/') || previous.startsWith('//')) return false
  const target = router.resolve(previous)
  const record = target.matched.at(-1)
  if (!record || !target.meta.requiresAuth || !canAccess(target.meta.roles, role)) return false
  const permission = pagePermissions[record.path]
  return !permission || auth.can(permission)
})
const fallback = computed(() => auth.user ? landingPath(auth.user.roleCode, auth.can) : '/login')

function goBack() {
  if (backPath.value) router.back()
  else if (fallback.value !== route.path) void router.replace(fallback.value)
}
</script>

<template>
  <UiButton :icon="ArrowLeft" :disabled="!backPath && fallback === route.path" @click="goBack">返回上一页</UiButton>
</template>
