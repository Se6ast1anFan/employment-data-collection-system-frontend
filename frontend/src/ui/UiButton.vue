<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useFormDisabled, useFormSize } from 'element-plus'
import Button from 'primevue/button'

const props = withDefaults(defineProps<{
  type?: string
  nativeType?: 'button' | 'submit' | 'reset'
  icon?: Component
  size?: 'small' | 'default' | 'large'
  loading?: boolean
  disabled?: boolean
  plain?: boolean
  text?: boolean
  link?: boolean
  round?: boolean
  circle?: boolean
}>(), { disabled: undefined })
const formSize = useFormSize()
const disabled = useFormDisabled()
const severity = computed(() => {
  switch (props.type) {
    case 'success': return 'success'
    case 'warning': return 'warn'
    case 'danger': return 'danger'
    case 'info': return 'info'
    case 'primary': return undefined
    default: return 'secondary'
  }
})
</script>

<template>
  <Button class="ui-button" :class="{ 'ui-icon-button': circle || (!$slots.default && !!icon) }"
    :type="nativeType ?? 'button'" :severity="severity" :size="formSize === 'small' || formSize === 'large' ? formSize : undefined"
    :disabled="disabled || loading" :loading="loading" :rounded="round || circle"
    :variant="text || link || type === 'text' ? 'text' : plain || (!type || type === 'default') ? 'outlined' : undefined">
    <template v-if="loading">
      <i class="pi pi-spinner pi-spin" aria-hidden="true" />
    </template>
    <component v-else-if="icon" :is="icon" class="ui-button-icon" aria-hidden="true" />
    <slot />
  </Button>
</template>
