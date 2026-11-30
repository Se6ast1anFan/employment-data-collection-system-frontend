import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import { createMemoryHistory, createRouter, createWebHistory } from 'vue-router'
import { expect, it, vi } from 'vitest'
import AnalysisChart from '@/components/AnalysisChart.vue'
import AppLayout from '@/components/AppLayout.vue'
import EnterpriseFilingLink from '@/components/EnterpriseFilingLink.vue'
import { seedOverviewFixtures } from '@/mock/overviewFixtures'
import { useAuthStore } from '@/stores/auth'
import { metricDefinitions } from '@/utils/week6'
import { effectiveReportText } from '@/utils/management'
import { emptyReport } from '@/utils/report'
import ProvinceAnalysisView from '@/views/ProvinceAnalysisView.vue'
import ProvinceFilingsView from '@/views/ProvinceFilingsView.vue'
import ProvinceProgressView from '@/views/ProvinceProgressView.vue'
import ProvinceSummaryView from '@/views/ProvinceSummaryView.vue'

vi.mock('@/services/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/auth')>()),
  apiMode: 'mock',
  authProvider: (await import('@/mock/auth')).mockAuthProvider,
}))

async function setup(path: string, history = createMemoryHistory()) {
  const router = createRouter({ history, routes: [
    { path: '/province/analysis', component: ProvinceAnalysisView },
    { path: '/province/filings', component: ProvinceFilingsView },
    { path: '/province/enterprise-progress', component: ProvinceProgressView, meta: { requiresAuth: true, roles: ['PROVINCE'] } },
    { path: '/province/summary', component: ProvinceSummaryView, meta: { requiresAuth: true, roles: ['PROVINCE'] } },
    { path: '/:rest(.*)*', component: { template: '<div />' } },
  ] })
  const pinia = createPinia()
  await useAuthStore(pinia).login({ username: 'demo_province', password: 'Demo@123456' })
  await router.push(path)
  return { router, global: { plugins: [pinia, router, ElementPlus], stubs: {
    RegionPicker: true,
    teleport: true,
    ElSelect: {
      props: ['modelValue'],
      emits: ['update:modelValue', 'change'],
      template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value); $emit(\'change\', $event.target.value)"><slot /></select>',
    },
    ElOption: { props: ['value', 'label'], template: '<option :value="value">{{ label }}</option>' },
  } } }
}

it('已备案企业按企业或账号编号打开同一详情，未备案企业留在查询页', async () => {
  seedOverviewFixtures()
  const { router, global } = await setup('/province/enterprise-progress')
  const link = mount(EnterpriseFilingLink, { global, props: { name: '演示企业', status: 'NO_FILING', enterpriseOrgId: '301' } })
  await link.get('button').trigger('click')
  expect(router.currentRoute.value.path).toBe('/province/enterprise-progress')
  expect(document.body.textContent).toContain('该企业尚未完成备案')

  await link.setProps({ name: '云杉装备（演示）', status: 'APPROVED', enterpriseOrgId: '95301' })
  await link.get('a').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toEqual({ tab: 'approved', enterpriseOrgId: '95301' })
  const view = mount(ProvinceFilingsView, { global })
  await vi.waitFor(() => expect(view.get('.el-drawer').text()).toContain('云杉装备（演示）'))
  expect(view.get('.el-tabs__item.is-active').text()).toBe('已备案')

  await router.push({ path: '/province/filings', query: { tab: 'approved', accountId: '95302' } })
  await vi.waitFor(() => expect(view.get('.el-drawer').text()).toContain('云舟商贸（演示）'))
  view.unmount()
  link.unmount()
})

it('连续多期折线可切换全部六项指标，保留空月份和各指标单位', async () => {
  const { global } = await setup('/province/analysis')
  const view = mount(ProvinceAnalysisView, { global })
  await vi.waitFor(() => expect(view.text()).toContain('载入演示样本'))
  const press = (label: string) => view.findAll('button').find(button => button.text() === label)!.trigger('click')
  await press('连续多期趋势')
  await press('载入演示样本')
  await vi.waitFor(() => expect(view.findComponent(AnalysisChart).exists()).toBe(true))
  const chart = view.getComponent(AnalysisChart)
  expect(chart.props('unit')).toBe('%')
  const selector = view.get('select[aria-label="趋势指标"]')
  for (const metric of metricDefinitions) {
    await selector.setValue(metric.key)
    expect(chart.props()).toMatchObject({ title: metric.label + '趋势', unit: metric.unit, mode: 'line' })
    expect(chart.props('points').find(point => point.label.includes('3 月'))?.value).toBeNull()
  }
  view.unmount()
})

it.each([
  ['两期六项对比', 2, 'CHART_DEMO_202601'],
  ['连续多期趋势', 5, 'CHART_DEMO_202603'],
] as const)('%s 的调查期可跳到数据汇总并自动查询', async (mode, count, periodCode) => {
  const { router, global } = await setup('/province/analysis')
  const view = mount(AppLayout, { global })
  try {
    const button = (label: string) => view.findAll('button').find(item => item.text() === label)!
    await vi.waitFor(() => expect(button('载入演示样本').attributes('disabled')).toBeUndefined())
    await button(mode).trigger('click')
    await button('载入演示样本').trigger('click')
    const links = () => view.findAll('.el-table__body a[href*="/province/summary?periodCode="]')
    await vi.waitFor(() => expect(links()).toHaveLength(count))
    await links().find(link => link.attributes('href')?.endsWith(periodCode))!.trigger('click')
    await vi.waitFor(() => expect(view.text()).toContain('有效企业报表'))
    expect(router.currentRoute.value.path).toBe('/province/summary')
    expect(router.currentRoute.value.query.periodCode).toBe(periodCode)
    expect(view.get<HTMLSelectElement>('.app-content select').element.value).toBe(periodCode)
  } finally {
    view.unmount()
  }
})

it('图表城市链接带入同一期次和城市，两张表独立筛选且每页五条', async () => {
  const { router, global } = await setup('/province/analysis')
  const scrollIntoView = vi.fn()
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true })
  const view = mount(AppLayout, { global })
  try {
    const cityLink = () => view.findAll('a').find(link => link.text() === '松岭市（演示）')
    await vi.waitFor(() => expect(cityLink()).toBeDefined())
    await cityLink()!.trigger('click')
    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
    expect(router.currentRoute.value.fullPath).toBe('/province/summary?periodCode=CHART_DEMO_202605&cityCode=CHART_C2')
    const selector = view.get<HTMLSelectElement>('select[aria-label="有效企业报表所属城市"]')
    expect(selector.element.value).toBe('CHART_C2')
    const table = (index: number) => view.findAll('.el-table')[index]!
    const rows = (index: number) => table(index).findAll('.el-table__body tbody > tr')
    expect(rows(1)).toHaveLength(2)
    expect(table(1).text()).toContain('松岭制造（演示）')
    expect(table(1).text()).not.toContain('云峰设备（演示）')
    expect(rows(2)).toHaveLength(5)

    await selector.setValue('')
    await vi.waitFor(() => expect(rows(1)).toHaveLength(5))
    await view.findAll('.el-pagination')[0]!.get('.btn-next').trigger('click')
    await vi.waitFor(() => expect(rows(1)).toHaveLength(1))
    expect(rows(2)).toHaveLength(5)
    await view.findAll('.el-pagination')[1]!.get('.btn-next').trigger('click')
    await vi.waitFor(() => expect(rows(2)).toHaveLength(1))

    const enterpriseSelector = view.get<HTMLSelectElement>('select[aria-label="报送期企业信息所属城市"]')
    expect(enterpriseSelector.element.value).toBe('')
    await enterpriseSelector.setValue('CHART_C2')
    await vi.waitFor(() => expect(rows(2)).toHaveLength(2))
    expect(table(2).text()).toContain('松岭制造（演示）')
    expect(table(2).text()).not.toContain('云峰设备（演示）')
    expect(selector.element.value).toBe('')
    expect(rows(1)).toHaveLength(1)

    await enterpriseSelector.setValue('')
    await vi.waitFor(() => expect(rows(2)).toHaveLength(5))
  } finally {
    view.unmount()
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  }
})

it('城市链接筛选有效报表，从已备案详情返回后恢复汇总和企业进度筛选', async () => {
  seedOverviewFixtures()
  const url = '/province/summary?periodCode=MOCK_OPEN'
  window.history.replaceState(null, '', url)
  const history = createWebHistory()
  const scrollIntoView = vi.fn()
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true })
  const { router, global } = await setup(url, history)
  const view = mount(AppLayout, { global: { ...global, stubs: { ...global.stubs, transition: false } } })
  try {
    const button = (label: string) => view.findAll('button').find(item => item.text() === label)
    const closeAndReturn = async (destination: string) => {
      await view.get('.el-drawer__close-btn').trigger('click')
      await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({ tab: 'approved' }))
      await button('返回上一页')!.trigger('click')
      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(destination))
    }
    await vi.waitFor(() => expect(button('玉溪市（演示）')).toBeDefined())
    await button('玉溪市（演示）')!.trigger('click')
    const select = 'select[aria-label="有效企业报表所属城市"]'
    const reports = () => view.findAll('.el-table')[1]!
    await vi.waitFor(() => expect((view.get(select).element as HTMLSelectElement).value).toBe('530400'))
    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
    expect(reports().text()).toContain('玉泉设备（演示）')
    expect(reports().text()).not.toContain('云杉装备（演示）')
    expect(reports().findAll('th').map(header => header.text())).not.toContain('调查期')

    await reports().findAll('button').find(item => item.text() === '玉泉设备（演示）')!.trigger('click')
    await vi.waitFor(() => expect(view.get('.el-drawer').text()).toContain('玉泉设备（演示）'))
    expect(router.currentRoute.value.path).toBe('/province/filings')
    await closeAndReturn(url)
    expect((view.get(select).element as HTMLSelectElement).value).toBe('530400')
    expect(reports().text()).toContain('玉泉设备（演示）')

    await view.get(select).setValue('')
    await vi.waitFor(() => expect(reports().text()).toContain('云杉装备（演示）'))

    const progress = '/province/enterprise-progress?periodCode=MOCK_OPEN&cityCode=530400'
    await router.push(progress)
    await vi.waitFor(() => expect(button('本期未上报 2')).toBeDefined())
    await button('本期未上报 2')!.trigger('click')
    await vi.waitFor(() => expect(view.get('.result-summary').text()).toContain('本期未上报'))
    await view.findAll('a').find(link => link.text() === '玉川商贸（演示）')!.trigger('click')
    await vi.waitFor(() => expect(view.get('.el-drawer').text()).toContain('玉川商贸（演示）'))
    await closeAndReturn(progress)
    expect(view.get('.result-summary').text()).toContain('530400')
    expect(view.get('.result-summary').text()).toContain('本期未上报')
  } finally {
    view.unmount()
    history.destroy()
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
    window.history.replaceState(null, '', '/')
  }
})

it('有效报表优先显示字典名称，旧代码和空值按实际情况显示', () => {
  const effectiveForm = {
    ...emptyReport(), baselineEmploymentCount: 100, periodEmploymentCount: 96,
    reductionTypeCode: 'TYPE_OTHER', primaryReasonCode: 'ADDED_LATER', secondaryReasonCode: 'UNKNOWN',
  }
  const row = { effectiveForm, effectiveFormLabels: { primaryReasonCode: '合同到期' } }
  expect(effectiveReportText(row, 'reductionTypeCode')).toBe('其他原因')
  expect(effectiveReportText(row, 'primaryReasonCode')).toBe('合同到期')
  expect(effectiveReportText(row, 'secondaryReasonCode')).toBe('未识别的减员原因')
  expect(effectiveReportText(row, 'tertiaryReasonCode')).toBe('—')
})
