import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import { expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import ProvinceRolesView from '@/views/ProvinceRolesView.vue'

const api = vi.hoisted(() => ({
  roles: vi.fn(),
  permissions: vi.fn(),
  createRole: vi.fn(),
}))
vi.mock('@/services/admin', () => ({ getAdmin: async () => api }))

it('缺少功能名称时按权限代码显示业务分组，保存使用原权限代码', async () => {
  api.roles.mockResolvedValue({ data: { items: [], page: 0, total: 0 } })
  api.permissions.mockResolvedValue({ data: { items: [
    { code: 'PROVINCE.FILING.READ', level: 'PROVINCE', feature: '', operation: '查看' },
    { code: 'PROVINCE.FILING.APPROVE', level: 'PROVINCE', feature: 'FILING', operation: '通过' },
    { code: 'PROVINCE.REPORT.READ', level: 'PROVINCE', operation: '查看' },
    { code: 'CITY.REPORT.READ', level: 'CITY', operation: '查看' },
  ] } })
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.token = 'mock-token'
  auth.user = { id: '1', orgId: '100', orgName: '演示省', displayName: '演示管理员', roleCode: 'PROVINCE',
    permissions: ['PROVINCE.ROLE.CREATE', 'PROVINCE.ROLE.READ'] }
  const wrapper = mount(ProvinceRolesView, { global: {
    plugins: [pinia, ElementPlus], stubs: { teleport: true, ElSelect: true, ElOption: true, ElTable: true },
  } })
  try {
    const button = (label: string) => wrapper.findAll('button').find(item => item.text() === label)!
    await button('创建功能角色').trigger('click')
    await vi.waitFor(() => expect(wrapper.findAll('.permission-group h3').map(title => title.text())).toEqual(['企业备案', '报表管理']))
    const filing = wrapper.get('.permission-group[aria-label="企业备案"]')
    expect(filing.text()).toContain('通过')
    await wrapper.get('.el-dialog input[maxlength="50"]').setValue('备案审核人员')
    await filing.findAll('input[type="checkbox"]')[1]!.setValue(true)
    await button('保存角色').trigger('click')
    await vi.waitFor(() => expect(api.createRole).toHaveBeenCalledWith({
      name: '备案审核人员', level: 'PROVINCE', permissionCodes: ['PROVINCE.FILING.APPROVE'],
    }, 'mock-token'))
  } finally {
    wrapper.unmount()
  }
})
