import type { TableColumnCtx } from 'element-plus'

type PageQuery = { page: number; size: number }
type Compare = TableColumnCtx['sortMethod']
type Row = Parameters<Compare>[0]
type PageData = PageQuery & { items: Row[]; total: number }
export type TableSortChange = { column: Pick<TableColumnCtx, 'sortMethod'> | null; order: 'ascending' | 'descending' | null }

export function createPagedTableSort() {
  let compare: Compare | undefined
  let snapshot: { key: string; data: PageData; compare?: Compare; ordered?: Row[] } | undefined
  let request = 0

  function setSort({ column, order }: TableSortChange) {
    const method = column?.sortMethod
    const direction = order === 'descending' ? -1 : 1
    compare = method && order ? (left, right) => direction * method(left, right) : undefined
  }

  async function read<Query extends PageQuery, Data extends PageData>(
    query: Query, fetch: (query: Query) => Promise<Data>, reuse = false, scope = '',
  ): Promise<Data> {
    const id = ++request
    const order = compare
    if (!reuse) snapshot = undefined
    if (!order) return fetch(query)

    const { page, size, ...filters } = query
    const key = JSON.stringify([scope, Object.entries(filters).sort(([a], [b]) => a.localeCompare(b))])
    let current = snapshot?.key === key ? snapshot : undefined
    if (!current) {
      const first = await fetch({ ...query, page: 0, size: 100 })
      const items = [...first.items]
      for (let index = 1; items.length < first.total; index++) {
        const next = await fetch({ ...query, page: index, size: 100 })
        if (next.page !== index || next.total !== first.total || !next.items.length) {
          throw new Error('列表在排序期间发生变化，请刷新后重试。')
        }
        items.push(...next.items)
      }
      if (items.length !== first.total) throw new Error('未能读取完整列表，请刷新后重试。')
      current = { key, data: { ...first, items } }
    }
    if (current.compare !== order) {
      current.ordered = [...current.data.items].sort(order)
      current.compare = order
    }
    if (id === request) snapshot = current
    const currentPage = Math.min(page, Math.max(0, Math.ceil(current.data.total / size) - 1))
    return { ...current.data, page: currentPage, size, items: current.ordered!.slice(currentPage * size, (currentPage + 1) * size) } as Data
  }

  return { setSort, read }
}
