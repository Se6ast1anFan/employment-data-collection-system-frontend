<script setup lang="ts">
import type { CitySummary } from '@/types/management'

defineProps<{ cityCode: string; cities: readonly CitySummary[]; label: string; disabled: boolean }>()
const emit = defineEmits<{ change: [cityCode: string] }>()
</script>

<template>
  <el-form inline :disabled="disabled" @submit.prevent>
    <el-form-item label="所属城市">
      <el-select :model-value="cityCode" :empty-values="[null, undefined]" :aria-label="label"
        style="width:260px" @change="emit('change', $event)">
        <el-option label="全部城市" value="" />
        <el-option v-if="cityCode && !cities.some(city => city.cityRegionCode === cityCode)"
          label="链接指定的城市" :value="cityCode" />
        <el-option v-for="city in cities" :key="city.cityOrgId" :label="city.cityName" :value="city.cityRegionCode" />
      </el-select>
    </el-form-item>
    <slot />
  </el-form>
</template>
