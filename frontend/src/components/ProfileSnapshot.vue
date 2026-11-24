<script setup lang="ts">
import { computed } from 'vue'
import type { EnterpriseProfileFields, FilingProfileLabels, RegionInfo } from '@/types/filing'
import { filingProfileRows } from '@/utils/filingPresentation'

const props = defineProps<{ profile: EnterpriseProfileFields; region: RegionInfo; labels?: FilingProfileLabels }>()
const rows = computed(() => filingProfileRows(props.profile, props.region, props.labels))
</script>

<template>
  <el-descriptions :column="1" border class="profile-snapshot">
    <el-descriptions-item v-for="row in rows" :key="row.label" :label="row.label">
      <span class="profile-value">{{ row.value?.trim() ? row.value : '未填写' }}</span>
    </el-descriptions-item>
  </el-descriptions>
</template>

<style scoped>
.profile-value { white-space: pre-wrap; overflow-wrap: anywhere; }
.profile-snapshot :deep(.el-descriptions__label) { width: 9em; }
</style>
