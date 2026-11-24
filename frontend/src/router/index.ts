import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

import { landingPath, pagePermissions } from '@/config/navigation'
import { canAccess } from '@/router/access'
import { useAuthStore } from '@/stores/auth'

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/home' },
  { path: '/login', component: () => import('@/views/LoginView.vue'), meta: { title: '登录' } },
  { path: '/home', component: () => import('@/views/EmptyView.vue'), meta: { requiresAuth: true } },
  {
    path: '/enterprise/home',
    component: () => import('@/views/RoleHomeView.vue'),
    meta: { title: '企业工作台', requiresAuth: true, roles: ['ENTERPRISE'] },
  },
  {
    path: '/city/home',
    component: () => import('@/views/RoleHomeView.vue'),
    meta: { title: '市级工作台', requiresAuth: true, roles: ['CITY'] },
  },
  {
    path: '/province/home',
    component: () => import('@/views/RoleHomeView.vue'),
    meta: { title: '省级工作台', requiresAuth: true, roles: ['PROVINCE'] },
  },
  {
    path: '/enterprise/profile',
    component: () => import('@/views/EnterpriseProfileView.vue'),
    meta: { title: '企业基本信息', requiresAuth: true, roles: ['ENTERPRISE'] },
  },
  {
    path: '/enterprise/filing',
    component: () => import('@/views/EnterpriseFilingView.vue'),
    meta: { title: '备案状态', requiresAuth: true, roles: ['ENTERPRISE'] },
  },
  { path: '/enterprise/report/new', component: () => import('@/views/EnterpriseReportsView.vue'), meta: { title: '就业数据填报', requiresAuth: true, roles: ['ENTERPRISE'] } },
  { path: '/enterprise/report/batch', component: () => import('@/views/EnterpriseBatchView.vue'), meta: { title: '待上报报表', requiresAuth: true, roles: ['ENTERPRISE'] } },
  { path: '/enterprise/report/history', component: () => import('@/views/EnterpriseReportsView.vue'), meta: { title: '历史数据查询', requiresAuth: true, roles: ['ENTERPRISE'] } },
  { path: '/enterprise/notices', component: () => import('@/views/NoticesView.vue'), meta: { title: '通知浏览', requiresAuth: true, roles: ['ENTERPRISE'] } },
  { path: '/city/reports', component: () => import('@/views/ReviewReportsView.vue'), meta: { title: '辖区报表审核', requiresAuth: true, roles: ['CITY'] } },
  { path: '/city/notices', component: () => import('@/views/NoticesView.vue'), meta: { title: '通知管理', requiresAuth: true, roles: ['CITY'] } },
  {
    path: '/province/enterprise-accounts/new',
    component: () => import('@/views/ProvinceAccountCreateView.vue'),
    meta: { title: '创建企业账号', requiresAuth: true, roles: ['PROVINCE'] },
  },
  {
    path: '/province/filings',
    component: () => import('@/views/ProvinceFilingsView.vue'),
    meta: { title: '企业备案', requiresAuth: true, roles: ['PROVINCE'] },
  },
  { path: '/province/periods', component: () => import('@/views/ProvincePeriodsView.vue'), meta: { title: '调查期管理', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/reports', component: () => import('@/views/ReviewReportsView.vue'), meta: { title: '省级报表审核', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/summary', component: () => import('@/views/ProvinceSummaryView.vue'), meta: { title: '数据汇总', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/data/reports/:reportId', component: () => import('@/views/ProvinceCorrectionView.vue'), meta: { title: '修订与追溯', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/analysis', component: () => import('@/views/ProvinceAnalysisView.vue'), meta: { title: '就业数据分析', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/olap', component: () => import('@/components/Cube3dWorkspace.vue'), meta: { title: '多维分析', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/enterprise-progress', component: () => import('@/views/ProvinceProgressView.vue'), meta: { title: '企业进度查询', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/accounts', component: () => import('@/views/ProvinceAccountsView.vue'), meta: { title: '全省账号查询', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/notices', component: () => import('@/views/NoticesView.vue'), meta: { title: '通知管理', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/users', component: () => import('@/views/ProvinceUsersView.vue'), meta: { title: '用户管理', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/roles', component: () => import('@/views/ProvinceRolesView.vue'), meta: { title: '角色与权限', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/province/monitor', component: () => import('@/views/ProvinceMonitorView.vue'), meta: { title: '系统监控', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/integration', redirect: to => ({ path: '/province/national', query: to.query }) },
  { path: '/province/national', component: () => import('@/views/NationalReportView.vue'), meta: { title: '国家上报 · 模拟接口', requiresAuth: true, roles: ['PROVINCE'] } },
  { path: '/403', component: () => import('@/views/ForbiddenView.vue'), meta: { title: '无权限' } },
  { path: '/404', component: () => import('@/views/NotFoundView.vue'), meta: { title: '页面不存在' } },
  { path: '/:pathMatch(.*)*', redirect: '/404' },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: (to, from, saved) => saved ?? (to.path !== from.path ? { top: 0 } : false),
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  const role = auth.user?.roleCode
  if (to.path === '/login' && auth.isAuthenticated && role) return landingPath(role, auth.can)
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.path === '/home' && role) return landingPath(role, auth.can)
  if (!canAccess(to.meta.roles, role)) return '/403'
  const permission = pagePermissions[to.matched.at(-1)?.path ?? to.path]
  if (permission && !auth.can(permission)) return '/403'
  document.title = `${to.meta.title || '工作台'} - 云南省企业就业失业数据采集系统`
  return true
})
