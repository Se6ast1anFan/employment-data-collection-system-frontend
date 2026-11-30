import { expect, it, vi } from 'vitest'
import { createPagedTableSort, type TableSortChange } from '@/utils/pagedTableSort'

const column: NonNullable<TableSortChange['column']> = { sortMethod: (left, right) => Number(left.id) - Number(right.id) }

it('先读取全部接口分页，再排序并按展示页切片', async () => {
  const pager = createPagedTableSort()
  const items = Array.from({ length: 205 }, (_, index) => ({ id: 205 - index }))
  const fetch = vi.fn(async ({ status, page, size }: { status: string; page: number; size: number }) => ({
    items: items.slice(page * size, (page + 1) * size), total: items.length, page, size, status,
  }))
  const query = { status: 'APPROVED', page: 0, size: 10 }
  expect((await pager.read(query, fetch)).items[0]?.id).toBe(205)
  expect(fetch).toHaveBeenLastCalledWith(query)
  fetch.mockClear()

  pager.setSort({ column, order: 'ascending' })
  const first = await pager.read(query, fetch, true)
  expect(first.items.map(row => row.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  expect(first.status).toBe('APPROVED')
  expect(fetch.mock.calls.map(([q]) => q)).toEqual([0, 1, 2].map(page => ({ ...query, page, size: 100 })))
  expect((await pager.read({ ...query, page: 1 }, fetch, true)).items[0]?.id).toBe(11)
  expect((await pager.read({ ...query, page: 20 }, fetch, true)).items.map(row => row.id)).toEqual([201, 202, 203, 204, 205])

  pager.setSort({ column, order: 'descending' })
  expect((await pager.read(query, fetch, true)).items[0]?.id).toBe(205)
  expect(fetch).toHaveBeenCalledTimes(3)
  await pager.read({ ...query, status: 'PENDING' }, fetch, true)
  expect(fetch).toHaveBeenCalledTimes(6)
  items.push({ id: 206 })
  expect((await pager.read(query, fetch)).items[0]?.id).toBe(206)
})

it('完整结果读取失败时拒绝排序，并允许重新读取', async () => {
  const pager = createPagedTableSort()
  const items = Array.from({ length: 102 }, (_, index) => ({ id: 102 - index }))
  let fail = true
  const fetch = vi.fn(async ({ page, size }: { page: number; size: number }) => {
    if (fail && page === 1) return { items: [], total: 102, page, size }
    return { items: items.slice(page * size, (page + 1) * size), total: items.length, page, size }
  })
  const query = { page: 0, size: 5 }
  pager.setSort({ column, order: 'ascending' })
  await expect(pager.read(query, fetch, true)).rejects.toThrow('请刷新后重试')
  fail = false
  expect((await pager.read(query, fetch, true)).items[0]?.id).toBe(1)
  expect(fetch).toHaveBeenCalledTimes(4)
})
