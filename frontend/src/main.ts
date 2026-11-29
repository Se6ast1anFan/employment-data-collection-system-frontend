import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import PrimeVue from 'primevue/config'
import 'element-plus/dist/index.css'
import 'primeicons/primeicons.css'

import App from './App.vue'
import { router } from './router'
import { useAuthStore } from './stores/auth'
import { primeOptions } from './ui/prime'
import './styles.css'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
app.use(router)
app.use(ElementPlus, { locale: zhCn })
app.use(PrimeVue, primeOptions)

window.addEventListener('auth:unauthorized', () => {
  useAuthStore(pinia).clearSession()
  router.replace('/login')
})
window.addEventListener('auth:forbidden', () => {
  void useAuthStore(pinia).refreshUser().catch(() => {})
  void router.replace('/403')
})

async function mountApp() {
  if (import.meta.env.VITE_API_MODE === 'mock') {
    const { seedOverviewFixtures } = await import('./mock/overviewFixtures')
    seedOverviewFixtures()
  }
  app.mount('#app')
}

void mountApp()
