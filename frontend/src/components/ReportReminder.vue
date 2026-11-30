<script setup lang="ts">
import UiButton from '@/ui/UiButton.vue'
import UiMessage from '@/ui/UiMessage.vue'
import { computed, reactive, ref, watch } from 'vue'
import { ApiError } from '@/services/api'
import { reportProvider } from '@/services/report'
import { reminderProvider } from '@/services/reportReminders'
import { useAuthStore } from '@/stores/auth'
import type { ReminderAudience, ReminderPreview } from '@/types/week6'
import type { SurveyPeriod } from '@/types/report'
import { codePointLength, noticeErrors } from '@/utils/week6'

const props = defineProps<{ initialPeriodCode?: string; disabled?: boolean }>()
const emit = defineEmits<{ closed: []; sent: [message: string] }>()
const auth = useAuthStore()
const open = ref(false)
const busy = ref(false)
const periodsBusy = ref(false)
const periodsError = ref('')
const periods = ref<SurveyPeriod[]>([])
const periodCode = ref('')
const canReadPeriods = computed(() => auth.can('PROVINCE.PERIOD.READ'))
const audience = ref<ReminderAudience>('BOTH')
const preview = ref<ReminderPreview>()
const error = ref('')
const fields = reactive({ title: '', content: '' })
const validation = ref<Record<string, string>>({})
const hasRecipients = computed(() => !!(preview.value && (preview.value.cityCount || preview.value.enterpriseCount)))

async function refreshPreview() {
  if (busy.value || !periodCode.value.trim()) return
  busy.value = true
  preview.value = undefined
  error.value = ''
  try {
    preview.value = (await reminderProvider.preview(periodCode.value.trim(), audience.value, auth.token!)).data
  } catch (cause) {
    error.value = cause instanceof ApiError && cause.status === 404 ? '当前后端暂未提供催报接口，或该调查期不可催报。'
      : cause instanceof Error ? cause.message : '读取收件范围失败，请重试。'
  } finally { busy.value = false }
}
async function loadPeriods() {
  if (!canReadPeriods.value || periodsBusy.value || periods.value.length) return
  periodsBusy.value = true
  periodsError.value = ''
  try {
    periods.value = (await reportProvider.periods(auth.token!)).data.items.filter(item => !item.legacy)
    if (!periods.value.length) periodsError.value = '暂无可选调查期，可手动输入调查期代码。'
  } catch {
    periodsError.value = '无法读取调查期，可手动输入调查期代码。'
  } finally { periodsBusy.value = false }
}
function changePeriod() {
  preview.value = undefined
  error.value = ''
}
function show(code = '') {
  if (open.value) return
  audience.value = 'BOTH'
  fields.title = fields.content = ''
  validation.value = {}
  periodCode.value = code
  changePeriod()
  open.value = true
  void loadPeriods()
  if (code) void refreshPreview()
}
async function send() {
  if (!preview.value || !hasRecipients.value || busy.value || props.disabled) return
  validation.value = noticeErrors(fields)
  if (Object.keys(validation.value).length) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await reminderProvider.send({ ...fields, previewId: preview.value.previewId }, auth.token!)
    emit('sent', `催报通知已发送至 ${data.cityCount} 个市州、${data.enterpriseCount} 家企业。`)
    open.value = false
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 409) preview.value = undefined
    error.value = cause instanceof Error ? cause.message : '发送失败，请重试。'
  } finally { busy.value = false }
}
watch(() => props.initialPeriodCode, code => { if (code) show(code) }, { immediate: true })
</script>

<template>
    <UiButton :disabled="disabled" @click="show()">群发催报通知</UiButton>
    <el-dialog v-model="open" title="群发催报通知" width="min(700px, 96vw)" append-to-body
      :close-on-click-modal="!busy" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('closed')">
      <el-form id="report-reminder-form" label-position="top" :disabled="busy" @submit.prevent="send">
        <el-form-item label="调查期" required>
          <el-select v-if="canReadPeriods && !periodsError" v-model="periodCode" filterable placeholder="选择调查期"
            :loading="periodsBusy" @change="refreshPreview">
            <el-option v-if="periodCode && !periods.some(item => item.code === periodCode)" :value="periodCode" :label="periodCode" />
            <el-option v-for="item in periods" :key="item.code" :value="item.code" :label="item.label" />
          </el-select>
          <template v-else>
            <el-input v-model="periodCode" maxlength="32" placeholder="输入调查期代码" @input="changePeriod" />
            <span v-if="periodsError" class="muted">{{ periodsError }}</span>
          </template>
        </el-form-item>
        <el-form-item label="收件范围">
          <el-radio-group v-model="audience" @change="refreshPreview">
            <el-radio value="BOTH">市州和企业</el-radio>
            <el-radio value="CITIES">未报齐市州</el-radio>
            <el-radio value="ENTERPRISES">未上报企业</el-radio>
          </el-radio-group>
        </el-form-item>
        <div class="reminder-preview">
          <p v-if="preview" class="muted" role="status">{{ hasRecipients ? `预计送达 ${preview.cityCount} 个市州、${preview.enterpriseCount} 家企业` : '当前范围没有需要催报的收件组织。' }}</p>
          <p v-else-if="busy" class="muted" role="status">正在读取收件范围…</p>
          <UiMessage v-if="error" type="error" :title="error" :closable="false" show-icon />
          <UiButton v-if="!preview && !busy && periodCode.trim()" link type="primary" @click="refreshPreview">
            {{ error ? '重新预览' : '预览收件范围' }}
          </UiButton>
        </div>
        <el-form-item label="通知标题" required :error="validation.title">
          <el-input v-model="fields.title" placeholder="标题必填，最多50字" />
          <span class="muted">{{ codePointLength(fields.title.trim()) }} / 50 字</span>
        </el-form-item>
        <el-form-item label="通知正文" required :error="validation.content">
          <el-input v-model="fields.content" type="textarea" :rows="5" placeholder="正文必填，最多2000字，支持换行" />
          <span class="muted">{{ codePointLength(fields.content.trim()) }} / 2000 字</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <UiButton :disabled="busy" @click="open = false">取消</UiButton>
        <UiButton type="primary" native-type="submit" form="report-reminder-form" :disabled="disabled || !hasRecipients" :loading="busy">发送通知</UiButton>
      </template>
    </el-dialog>
</template>

<style scoped>
.reminder-preview { margin: -8px 0 16px; }
.reminder-preview p { margin: 0; }
.reminder-preview .ui-button { margin-top: 8px; }
</style>
