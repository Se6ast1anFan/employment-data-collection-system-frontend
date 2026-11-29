<script setup lang="ts">
import Card from 'primevue/card'

defineProps<{ shadow?: 'always' | 'hover' | 'never'; bodyStyle?: string | Record<string, string>; bodyClass?: string }>()
</script>

<template>
  <Card class="ui-card" :class="{ 'ui-card-hover': shadow === 'hover' }"
    :pt="{ body: { class: ['ui-card__body', bodyClass], style: bodyStyle } }">
    <template v-if="$slots.header" #header><div class="ui-card__header"><slot name="header" /></div></template>
    <template #content><slot /></template>
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </Card>
</template>
