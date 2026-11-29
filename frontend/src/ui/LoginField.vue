<script setup lang="ts">
import { ref } from 'vue'
import { useFormDisabled, useFormItem, useFormItemInputId } from 'element-plus'
import InputText from 'primevue/inputtext'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ id?: string; disabled?: boolean; password?: boolean }>()
const model = defineModel<string>({ required: true })
const { formItem } = useFormItem()
const { inputId } = useFormItemInputId(props, { formItemContext: formItem })
const disabled = useFormDisabled()
const revealed = ref(false)

function validate(trigger: 'blur' | 'change') {
  void formItem?.validate(trigger).catch(() => false)
}
</script>

<template>
  <div class="login-field" :class="{ 'login-field--password': password }">
    <InputText v-bind="$attrs" :id="inputId" v-model="model" fluid
      :type="password && !revealed ? 'password' : 'text'" :disabled="disabled"
      :invalid="formItem?.validateState === 'error'"
      @blur="validate('blur')" @change="validate('change')" />
    <button v-if="password" class="login-reveal" type="button" :disabled="disabled"
      :aria-label="revealed ? '隐藏密码' : '显示密码'" :aria-pressed="revealed"
      @mousedown.prevent @keyup.enter.stop @click="revealed = !revealed">
      <i class="pi" :class="revealed ? 'pi-eye-slash' : 'pi-eye'" aria-hidden="true" />
    </button>
  </div>
</template>
