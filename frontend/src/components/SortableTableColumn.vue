<script setup lang="ts">
import { ElTableColumn, type TableColumnCtx } from 'element-plus'
import { inject } from 'vue'
import { localTableSortKey } from '@/config/pagination'

defineOptions({ inheritAttrs: false })

type TableRow = Parameters<TableColumnCtx['sortMethod']>[0]
type SortValue = string | number | boolean | null | undefined
type SortKey = SortValue | SortValue[]

const props = defineProps<{
  prop: string
  sortValue?: (row: TableRow) => SortKey
  sortLabels?: Readonly<Record<string, string>>
}>()
const sortable = inject(localTableSortKey, false) ? 'custom' : true

const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
const sortOrders: ('ascending' | 'descending')[] = ['ascending', 'descending']

function valueAt(row: TableRow): SortKey {
  if (props.sortValue) return props.sortValue(row)
  let value: unknown = row
  for (const key of props.prop.split('.')) {
    if (typeof value !== 'object' || value === null) return undefined
    value = (value as Record<string, unknown>)[key]
  }
  if (typeof value === 'string' && props.prop.endsWith('At')) {
    const time = Date.parse(value)
    return Number.isFinite(time) ? time : null
  }
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : null
}

function compareValue(left: SortValue, right: SortValue) {
  if (props.sortLabels) {
    if (typeof left === 'string') left = props.sortLabels[left] ?? left
    if (typeof right === 'string') right = props.sortLabels[right] ?? right
  }
  if (left === right) return 0
  const leftEmpty = left == null || left === ''
  const rightEmpty = right == null || right === ''
  if (leftEmpty || rightEmpty) return Number(leftEmpty) - Number(rightEmpty)
  if (typeof left === 'number' && typeof right === 'number') return left - right
  if (typeof left === 'boolean' && typeof right === 'boolean') return Number(left) - Number(right)
  return collator.compare(String(left), String(right))
}

function sortRows(left: TableRow, right: TableRow) {
  const first = valueAt(left)
  const second = valueAt(right)
  if (!Array.isArray(first) && !Array.isArray(second)) return compareValue(first, second)
  const leftValues = Array.isArray(first) ? first : [first]
  const rightValues = Array.isArray(second) ? second : [second]
  for (let index = 0; index < Math.max(leftValues.length, rightValues.length); index++) {
    const order = compareValue(leftValues[index], rightValues[index])
    if (order) return order
  }
  return 0
}
</script>

<template>
  <ElTableColumn v-bind="$attrs" :prop="prop" :sortable="sortable" :sort-orders="sortOrders" :sort-method="sortRows"
    label-class-name="table-sort-heading">
    <template #header="{ column }">
      <button type="button" class="table-sort-trigger"
        :aria-label="`${column.label}，${column.order === 'ascending' ? '当前升序，切换降序' : column.order === 'descending' ? '当前降序，切换升序' : '点击升序排列'}`">
        <span>{{ column.label }}</span>
        <span aria-hidden="true" class="table-sort-direction">{{ column.order === 'ascending' ? '↑' : column.order === 'descending' ? '↓' : '↕' }}</span>
      </button>
    </template>
    <template v-if="$slots.default" #default="scope"><slot v-bind="scope" /></template>
  </ElTableColumn>
</template>

<style>
.table-sort-heading .caret-wrapper { display: none; }
.table-sort-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  text-align: inherit;
  cursor: pointer;
}
.table-sort-trigger > span:first-child { text-decoration: underline; text-underline-offset: 0.2em; }
.table-sort-direction { flex: none; }
.table-sort-trigger:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
