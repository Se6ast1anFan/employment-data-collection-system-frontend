<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Expand, Fold, Menu, SwitchButton } from '@element-plus/icons-vue'

import { getMenusForRole, pagePermissions, roleNames } from '@/config/navigation'
import { useAuthStore } from '@/stores/auth'
import PageBackButton from '@/components/PageBackButton.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const menuOpen = ref(false)
const desktopCollapsed = ref(false)
const menuToggle = ref<HTMLButtonElement>()
const navigation = ref<HTMLElement>()
const retainedViews = ['ProvinceProgressView', 'ProvinceAccountsView', 'ProvinceSummaryView', 'ProvinceAnalysisView']
const retainedPaths = ['/province/enterprise-progress', '/province/accounts', '/province/summary', '/province/analysis']
const retainedKey = computed(() => retainedPaths.includes(route.path)
  ? `${route.fullPath}:${router.options.history.state.position ?? ''}`
  : undefined)
const sessionKey = computed(() => JSON.stringify([auth.token, auth.user?.orgId, auth.user?.permissions]))

const role = computed(() => auth.user?.roleCode)
const menus = computed(() => role.value ? getMenusForRole(role.value).filter(item => auth.can(pagePermissions[item.path])) : [])
const roleLabel = computed(() => role.value ? roleNames[role.value] : '')
const avatarText = computed(() => {
  const name = auth.user?.displayName?.trim() ?? ''
  return name ? [...name][0]! : '用'
})
const groupLabels = {
  ENTERPRISE: ['企业备案', '调查填报', '通知'],
  CITY: ['辖区审核', '通知'],
  PROVINCE: ['备案与调查期', '审核与进度', '分析与报送', '通知与系统'],
}
const groupPaths = {
  ENTERPRISE: [['profile', 'filing'], ['report/new', 'report/batch', 'report/history'], ['notices']],
  CITY: [['reports'], ['notices']],
  PROVINCE: [
    ['enterprise-accounts/new', 'filings', 'periods'],
    ['reports', 'enterprise-progress', 'accounts'],
    ['summary', 'analysis', 'olap', 'national'],
    ['notices', 'users', 'roles', 'monitor'],
  ],
}
const navigationIcons: Record<string, string> = {
  home: 'home', profile: 'id-card', filing: 'verified', 'report/new': 'file-edit',
  'report/batch': 'inbox', 'report/history': 'history', notices: 'bell',
  'enterprise-accounts/new': 'user-plus', filings: 'briefcase', periods: 'calendar',
  reports: 'list-check', 'enterprise-progress': 'chart-line', accounts: 'address-book',
  summary: 'th-large', analysis: 'chart-bar', olap: 'box', national: 'send',
  users: 'users', roles: 'shield', monitor: 'gauge',
}
const homeMenu = computed(() => menus.value.find(item => item.path.endsWith('/home')))
const groups = computed(() => {
  const currentRole = role.value
  if (!currentRole) return []
  const prefix = `/${currentRole.toLowerCase()}/`
  const groups = groupPaths[currentRole].map((paths, index) => ({
    label: groupLabels[currentRole][index],
    items: paths.flatMap(path => menus.value.filter(menu => menu.path === prefix + path)),
  }))
  const remaining = menus.value.filter(menu => !groups.some(group => group.items.includes(menu)))
  return [{ label: '', items: remaining }, ...groups].filter(group => group.items.length)
})

async function toggleMenu() {
  menuOpen.value = !menuOpen.value
  if (menuOpen.value) {
    await nextTick()
    const currentLink = navigation.value?.querySelector<HTMLAnchorElement>('a[aria-current="page"]')
    const firstLink = navigation.value?.querySelector<HTMLAnchorElement>('a')
    const link = currentLink ?? firstLink
    link?.focus()
  }
}

function closeMenu(restoreFocus = false) {
  if (!menuOpen.value) return
  menuOpen.value = false
  if (restoreFocus) menuToggle.value?.focus()
}

watch(() => route.path, () => closeMenu(true))
watch(() => auth.user, () => {
  const permission = pagePermissions[route.matched.at(-1)?.path ?? route.path]
  if (auth.user && permission && !auth.can(permission)) void router.replace('/403')
})

function logout() {
  auth.clearSession()
  router.replace('/login')
}
</script>

<template>
  <div class="app-shell" :class="{ 'app-shell--collapsed': desktopCollapsed }" @keydown.esc="closeMenu(true)">
    <header class="app-header">
      <div class="header-context">
        <UiButton text class="desktop-nav-toggle" :icon="desktopCollapsed ? Expand : Fold" :aria-label="desktopCollapsed ? '展开侧边栏' : '收起侧边栏'" :aria-expanded="!desktopCollapsed" aria-controls="role-navigation" @click="desktopCollapsed = !desktopCollapsed" />
        <button ref="menuToggle" type="button" class="nav-toggle" :aria-expanded="menuOpen" aria-controls="role-navigation" @click="toggleMenu">
          <el-icon aria-hidden="true"><Menu /></el-icon> 菜单
        </button>
        <PageBackButton />
        <nav class="header-breadcrumb" aria-label="当前位置">
          <template v-if="homeMenu && route.path !== homeMenu.path">
            <router-link :to="homeMenu.path" class="breadcrumb-home">{{ homeMenu.label }}</router-link>
            <i class="pi pi-angle-right" aria-hidden="true" />
          </template>
          <span class="header-title" aria-current="page">{{ route.meta.title }}</span>
        </nav>
      </div>
      <div class="header-user">
        <span class="user-avatar" aria-hidden="true">{{ avatarText }}</span>
        <div class="user-summary">
          <strong>{{ auth.user?.displayName }}</strong>
          <span>{{ auth.user?.orgName }}</span>
        </div>
        <UiButton :icon="SwitchButton" @click="logout">退出</UiButton>
      </div>
    </header>
    <aside class="app-sidebar" :class="{ 'app-sidebar--open': menuOpen }">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">云</span>
        <div class="brand-text"><strong>就业数据采集</strong><span>{{ roleLabel }}</span></div>
      </div>
      <nav id="role-navigation" ref="navigation" class="role-menu" aria-label="业务导航">
        <div v-for="group in groups" :key="group.label" class="nav-group">
          <p v-if="group.label" class="nav-group-title">{{ group.label }}</p>
          <router-link v-for="item in group.items" :key="item.path" :to="item.path" class="nav-link" @click="closeMenu(true)">
            <span class="nav-icon"><i class="pi" :class="'pi-' + (navigationIcons[item.path.split('/').slice(2).join('/')] ?? 'file')" aria-hidden="true" /></span>
            <span>{{ item.label }}</span>
          </router-link>
        </div>
      </nav>
    </aside>
    <main class="app-content">
      <RouterView v-slot="{ Component }">
        <KeepAlive :key="sessionKey" :include="retainedViews" :max="12">
          <component :is="Component" :key="retainedKey" />
        </KeepAlive>
      </RouterView>
    </main>
  </div>
</template>
