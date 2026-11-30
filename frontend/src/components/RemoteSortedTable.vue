<script setup lang="ts">
import { provide } from 'vue'
import { localTableSortKey } from '@/config/pagination'

provide(localTableSortKey, true)
</script>

<template>
  <el-table><slot /></el-table>
</template>
