<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import PageBackButton from '@/components/PageBackButton.vue'
</script>

<template>
  <main class="error-page">
    <el-result icon="info" title="404" sub-title="访问的页面不存在">
      <template #extra><PageBackButton /><UiButton type="primary" @click="$router.push('/home')">返回工作台</UiButton></template>
    </el-result>
  </main>
</template>
