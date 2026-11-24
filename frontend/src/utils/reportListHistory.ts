import { watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

export function useReportListHistory(period: Ref<string>, status: Ref<string>, page: Ref<number>, isList = () => true) {
  const route = useRoute()
  const auth = useAuthStore()
  watch([period, status, page], () => {
    const state = window.history.state
    if (!isList() || !auth.user || state?.current !== route.fullPath) return
    window.history.replaceState({
      ...state, reportList: { userId: auth.user.id, period: period.value, status: status.value, page: page.value },
    }, '')
  })
  return () => {
    const state = window.history.state
    const saved = state?.current === route.fullPath && isList() ? state.reportList : undefined
    if (!saved || saved.userId !== auth.user?.id) return undefined
    return { period: String(saved.period ?? ''), status: String(saved.status ?? ''), page: Number(saved.page) || 1 }
  }
}
