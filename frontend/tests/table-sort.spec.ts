import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { expect, it, vi } from 'vitest'
import { computed, defineComponent, ref } from 'vue'
import LocalPagedTable from '@/components/LocalPagedTable.vue'
import SortableTableColumn from '@/components/SortableTableColumn.vue'

it('按列名循环升降序，支持中文、负数、自然编号和带时区的时间', async () => {
  const view = mount({
    components: { SortableTableColumn },
    data: () => ({
      rows: [
        { name: '昆明企业10', current: 110, baseline: 100, submittedAt: '2026-11-21T10:30:00+08:00' },
        { name: '保山企业3', current: 98, baseline: 100, submittedAt: '2026-11-21T03:00:00Z' },
        { name: '昆明企业2', current: 102, baseline: 100, submittedAt: '2026-11-21T10:00:00+08:00' },
      ],
    }),
    template: `<el-table :data="rows" row-key="name">
      <el-table-column type="selection" />
      <SortableTableColumn prop="name" label="企业名称" />
      <SortableTableColumn prop="netChange" label="净变化" :sort-value="row => row.current - row.baseline">
        <template #default="{ row }">{{ row.current - row.baseline }} 人</template>
      </SortableTableColumn>
      <SortableTableColumn prop="submittedAt" label="提交时间" />
      <el-table-column label="操作"><template #default><button type="button">查看</button></template></el-table-column>
    </el-table>`,
  }, { global: { plugins: [ElementPlus] } })

  const names = () => view.findAll('.el-table__body tbody tr').map(row => row.findAll('td')[1]!.text())
  const header = (label: string) => view.get(`button[aria-label^="${label}，"]`)
  await vi.waitFor(() => expect(view.findAll('th .table-sort-trigger')).toHaveLength(3))
  await header('企业名称').trigger('click')
  expect(names()).toEqual(['保山企业3', '昆明企业2', '昆明企业10'])
  expect(header('企业名称').attributes('aria-label')).toContain('当前升序')
  await header('企业名称').trigger('click')
  expect(names()).toEqual(['昆明企业10', '昆明企业2', '保山企业3'])
  await header('企业名称').trigger('click')
  expect(names()).toEqual(['保山企业3', '昆明企业2', '昆明企业10'])

  await header('净变化').trigger('click')
  const changes = () => view.findAll('.el-table__body tbody tr').map(row => row.findAll('td')[2]!.text())
  expect(changes()).toEqual(['-2 人', '2 人', '10 人'])
  await header('净变化').trigger('click')
  expect(changes()).toEqual(['10 人', '2 人', '-2 人'])

  await header('提交时间').trigger('click')
  expect(names()).toEqual(['昆明企业2', '昆明企业10', '保山企业3'])
  expect(view.findAll('th .table-sort-trigger')).toHaveLength(3)
  view.unmount()
})

it('本地表格每页最多十行，翻页及余量变化后仍按全表排序', async () => {
  const view = mount(defineComponent({
    components: { LocalPagedTable, SortableTableColumn },
    props: { count: { type: Number, required: true } },
    setup(props) {
      const rows = computed(() => Array.from({ length: props.count }, (_, index) => ({ id: props.count - index })))
      return { rows }
    },
    template: `<LocalPagedTable :data="rows" row-key="id">
      <SortableTableColumn prop="id" label="编号" />
    </LocalPagedTable>`,
  }), { props: { count: 23 }, global: { plugins: [ElementPlus] } })

  const ids = () => view.findAll('.el-table__body tbody tr').map(row => Number(row.text()))
  const clickHeader = () => view.get('.table-sort-trigger').trigger('click')
  try {
    await vi.waitFor(() => expect(view.find('.table-sort-trigger').exists()).toBe(true))
    expect(ids()).toEqual([23, 22, 21, 20, 19, 18, 17, 16, 15, 14])
    await clickHeader()
    expect(ids()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    await view.get('.btn-next').trigger('click')
    expect(ids()).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
    await view.get('.btn-next').trigger('click')
    expect(ids()).toEqual([21, 22, 23])
    await view.setProps({ count: 13 })
    expect(ids()).toEqual([11, 12, 13])
    await clickHeader()
    expect(ids()).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4])
  } finally {
    view.unmount()
  }
})

it('表格跨页保留勾选，重新读取时可清空全部勾选', async () => {
  const view = mount(defineComponent({
    components: { LocalPagedTable },
    setup() {
      const table = ref<{ clearSelection: () => void }>()
      const selected = ref<{ id: number }[]>([])
      const rows = Array.from({ length: 12 }, (_, index) => ({ id: index + 1 }))
      return { table, rows, selected }
    },
    template: `<LocalPagedTable ref="table" :data="rows" row-key="id" @selection-change="selected = $event">
      <el-table-column type="selection" reserve-selection />
      <el-table-column prop="id" label="编号" />
    </LocalPagedTable>
    <output>{{ selected.map(row => row.id).join(',') }}</output>
    <button class="clear-selection" @click="table.clearSelection()">清空</button>`,
  }), { global: { plugins: [ElementPlus] } })

  const firstCheckbox = () => view.get<HTMLInputElement>('.el-table__body tbody tr input[type="checkbox"]')
  try {
    await vi.waitFor(() => expect(view.findAll('.el-table__body input[type="checkbox"]')).toHaveLength(10))
    await firstCheckbox().setValue(true)
    await view.get('.btn-next').trigger('click')
    expect(view.findAll('.el-table__body input[type="checkbox"]')).toHaveLength(2)
    await firstCheckbox().setValue(true)
    expect(view.get('output').text()).toBe('1,11')
    await view.get('.btn-prev').trigger('click')
    expect(firstCheckbox().element.checked).toBe(true)
    await view.get('.clear-selection').trigger('click')
    expect(view.get('output').text()).toBe('')
    expect(firstCheckbox().element.checked).toBe(false)
  } finally {
    view.unmount()
  }
})
