<script setup lang="ts" generic="Row extends object">
import type { TableColumnCtx } from 'element-plus'
import { computed, provide, ref, shallowRef, watch } from 'vue'
import { localTableSortKey, provinceTablePageSize } from '@/config/pagination'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ data: readonly Row[]; loading?: boolean }>()
provide(localTableSortKey, true)

const page = ref(1)
const lastPage = computed(() => Math.max(1, Math.ceil(props.data.length / provinceTablePageSize)))
const compare = shallowRef<(left: Row, right: Row) => number>()
const orderedRows = computed(() => compare.value ? [...props.data].sort(compare.value) : props.data)
const visibleRows = computed(() => {
  const start = (Math.min(page.value, lastPage.value) - 1) * provinceTablePageSize
  return orderedRows.value.slice(start, start + provinceTablePageSize)
})

watch(lastPage, last => { if (page.value > last) page.value = last })

function sort({ column, order }: { column: TableColumnCtx<Row> | null; order: 'ascending' | 'descending' | null }) {
  const method = column?.sortMethod
  const direction = order === 'descending' ? -1 : 1
  compare.value = method && order ? (left, right) => direction * method(left, right) : undefined
  page.value = 1
}
</script>

<template>
  <el-table v-bind="$attrs" v-loading="loading" :data="visibleRows" @sort-change="sort"><slot /></el-table>
  <el-pagination v-if="lastPage > 1" v-model:current-page="page" :page-size="provinceTablePageSize"
    :total="data.length" :disabled="loading" layout="total,prev,pager,next" />
</template>
