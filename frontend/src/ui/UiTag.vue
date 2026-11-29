<script setup lang="ts">
import { computed } from 'vue'
import Tag from 'primevue/tag'

const props = defineProps<{ type?: string; effect?: 'dark' | 'light' | 'plain'; size?: string; round?: boolean }>()
const severity = computed(() => {
  const { type } = props
  if (type === 'warning') return 'warn'
  if (type === 'primary' || !type) return 'info'
  if (type === 'info') return 'secondary'
  return type
})
</script>

<template>
  <Tag class="ui-tag" :class="{ 'ui-tag-small': size === 'small', 'ui-tag-plain': effect === 'plain' }"
    :severity="severity" :rounded="round"><slot /></Tag>
</template>
