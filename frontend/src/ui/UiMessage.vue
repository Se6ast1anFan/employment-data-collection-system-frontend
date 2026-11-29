<script setup lang="ts">
import { computed } from 'vue'
import Message from 'primevue/message'

const props = withDefaults(defineProps<{
  title?: string
  description?: string
  type?: 'success' | 'warning' | 'info' | 'error'
  closable?: boolean
  showIcon?: boolean
  center?: boolean
}>(), { type: 'info', closable: true })

const icon = computed(() => ({
  info: 'pi-info-circle', success: 'pi-check-circle', warning: 'pi-exclamation-triangle', error: 'pi-times-circle',
})[props.type])
</script>

<template>
  <Message class="ui-message" :class="{ 'ui-message-centered': center }" :closable="closable"
    :severity="type === 'warning' ? 'warn' : type" :icon="showIcon ? 'pi ' + icon : undefined">
    <strong v-if="title || $slots.title" class="ui-message-title"><slot name="title">{{ title }}</slot></strong>
    <div v-if="description || $slots.default" class="ui-message-description"><slot>{{ description }}</slot></div>
  </Message>
</template>
