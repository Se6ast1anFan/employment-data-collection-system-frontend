import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import ProvinceMonitorView from '@/views/ProvinceMonitorView.vue'

it('真实接口未响应时结束等待并允许重试，离开页面取消请求和轮询', async () => {
  const hanging = (_url: string, _options?: RequestInit) => new Promise<Response>(() => {})
  const checkedAt = '2026-11-27T08:00:00Z'
  const check = { status: 'UP', checkedAt }
  const capacity = { ...check, usedBytes: 1, totalBytes: 2 }
  const fetch = vi.fn(hanging).mockImplementationOnce(hanging).mockResolvedValueOnce(new Response(JSON.stringify({
    code: 'OK', message: '', traceId: 'monitor-test',
    data: {
      sampledAt: checkedAt, cpu: { ...check, usagePercent: 12.5 }, memory: capacity, disk: capacity,
      backend: { ...check, version: 'test', startedAt: checkedAt }, mysql: check, rabbitmq: check, nationalReceiver: check,
    },
  })))
  vi.stubGlobal('fetch', fetch)
  vi.useFakeTimers()
  const pinia = createPinia()
  useAuthStore(pinia).token = 'test-token'
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/province/monitor', component: ProvinceMonitorView },
    { path: '/province/summary', component: { template: '<h1>数据汇总</h1>' } },
  ] })
  await router.push('/province/monitor')
  const view = mount({ template: '<div><nav><router-link to="/province/summary">数据汇总</router-link></nav><router-view /></div>' },
    { global: { plugins: [pinia, router, ElementPlus] } })
  try {
    await flushPromises()
    expect(view.get('.monitor-loading').text()).toContain('正在读取')
    expect(view.find('.el-loading-mask').exists()).toBe(false)
    expect(fetch.mock.calls[0]?.[0]).toContain('/province/admin/monitor')
    const initialSignal = fetch.mock.calls[0]?.[1]?.signal
    await vi.advanceTimersByTimeAsync(15_000)
    expect(initialSignal?.aborted).toBe(true)
    expect(view.text()).toContain('监控请求超过 15 秒')
    expect(view.find('.monitor-loading').exists()).toBe(false)

    const refresh = view.findAll('button').find(button => button.text() === '刷新监控')!
    await refresh.trigger('click')
    await flushPromises()
    expect(view.text()).toContain('12.5%')
    expect(view.text()).toContain('业务后端')
    await refresh.trigger('click')
    await flushPromises()
    const retrySignal = fetch.mock.calls[2]?.[1]?.signal
    expect(retrySignal?.aborted).toBe(false)
    await view.get('nav a').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/province/summary')
    expect(view.get('h1').text()).toBe('数据汇总')
    expect(retrySignal?.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetch).toHaveBeenCalledTimes(3)
  } finally {
    view.unmount()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
