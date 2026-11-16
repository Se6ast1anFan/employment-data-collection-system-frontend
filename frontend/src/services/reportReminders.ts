import { request } from '@/services/api'
import { apiMode } from '@/services/auth'
import type { ReminderAudience, ReminderPreview, ReminderResult, ReminderSend } from '@/types/week6'

const base = '/province/notices/report-reminders'
const post = (body: object) => ({ method: 'POST', body: JSON.stringify(body) })
export const reminderProvider = {
  async preview(periodCode: string, audience: ReminderAudience, token: string) {
    if (apiMode === 'mock') return (await import('@/mock/week6')).mockReminderProvider.preview(periodCode, audience, token)
    return request<ReminderPreview>(base + '/preview', post({ periodCode, audience }), token)
  },
  async send(body: ReminderSend, token: string) {
    if (apiMode === 'mock') return (await import('@/mock/week6')).mockReminderProvider.send(body, token)
    return request<ReminderResult>(base, post(body), token)
  },
}
