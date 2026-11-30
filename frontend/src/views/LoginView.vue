<script setup lang="ts">
import LoginField from '@/ui/LoginField.vue'
import UiButton from '@/ui/UiButton.vue'
import UiCard from '@/ui/UiCard.vue'
import UiTag from '@/ui/UiTag.vue'
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { landingPath } from '@/config/navigation'
import { mockAccounts } from '@/mock/auth'
import { canAccess } from '@/router/access'
import { ApiError } from '@/services/api'
import { apiMode } from '@/services/auth'
import { useAuthStore } from '@/stores/auth'
import type { LoginRequest } from '@/types/api'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const formRef = ref<FormInstance>()
const loading = ref(false)
const form = reactive<LoginRequest>({ username: '', password: '' })
const isMock = computed(() => apiMode === 'mock')

const rules: FormRules<LoginRequest> = {
  username: [
    { required: true, message: '请输入登录账号', trigger: 'blur' },
    { max: 64, message: '登录账号不能超过 64 个字符', trigger: 'blur' },
  ],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
}

function fillMock(username: string) {
  form.username = username
  form.password = 'Demo@123456'
}

async function submit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  loading.value = true
  try {
    await auth.login(form)
    const requested = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    const role = auth.user!.roleCode
    const requestedRoute = requested ? router.resolve(requested) : null
    const destination =
      requestedRoute && canAccess(requestedRoute.meta.roles, role)
        ? requested
        : landingPath(role, auth.can)
    await router.replace(destination)
    ElMessage.success('登录成功')
  } catch (error) {
    ElMessage.error(error instanceof ApiError || error instanceof Error ? error.message : '登录失败')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="login-page">
    <section class="login-intro">
      <div class="login-brand">
        <span class="brand-mark" aria-hidden="true">云</span>
        <span class="login-brand-text">
          <strong>云南省企业就业失业数据采集系统</strong>
          <span>Yunnan Employment &amp; Unemployment Data Collection</span>
        </span>
      </div>
      <p class="login-kicker"><i class="pi pi-sparkles" aria-hidden="true" />卓越工程综合训练 · 三端协同平台</p>
      <h1>云南省企业就业失业<br /><span class="login-title-accent">数据采集系统</span></h1>
      <p class="login-lead">面向企业、市州与省级管理部门的一体化数据采集平台，覆盖备案填报、分级审核、汇总分析与国家上报全流程。</p>
      <ol class="login-flow" aria-label="业务流程">
        <li><span class="login-step-index" aria-hidden="true">01</span><i class="pi pi-file-edit" aria-hidden="true" />企业填报</li>
        <li><span class="login-step-index" aria-hidden="true">02</span><i class="pi pi-check-square" aria-hidden="true" />市级审核</li>
        <li><span class="login-step-index" aria-hidden="true">03</span><i class="pi pi-chart-bar" aria-hidden="true" />省级汇总与分析</li>
      </ol>
      <ul class="login-stats" aria-label="系统概况">
        <li><strong>3</strong><span>角色端协同</span></li>
        <li><strong>16</strong><span>州市覆盖</span></li>
        <li><strong>6</strong><span>填报流程步骤</span></li>
      </ul>
    </section>
    <UiCard class="login-card" shadow="never">
      <div class="login-card__header">
        <div>
          <span class="login-card__eyebrow"><i class="pi pi-shield" aria-hidden="true" />Secure Access</span>
          <h2>用户登录</h2>
          <p>请输入系统账号和密码</p>
        </div>
        <UiTag v-if="isMock" type="warning">本地演示</UiTag>
      </div>
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" size="large" @keyup.enter="submit">
        <el-form-item label="登录账号" prop="username">
          <LoginField v-model="form.username" maxlength="64" autocomplete="username" placeholder="请输入账号" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <LoginField v-model="form.password" password autocomplete="current-password" placeholder="请输入密码" />
        </el-form-item>
        <UiButton type="primary" class="login-submit" :loading="loading" @click="submit">登录</UiButton>
      </el-form>
      <div v-if="isMock" class="mock-accounts">
        <span>演示账号（密码统一为 Demo@123456）</span>
        <UiButton v-for="account in mockAccounts" :key="account.username" text type="primary" @click="fillMock(account.username)">
          {{ account.displayName }}
        </UiButton>
      </div>
      <p class="login-security"><i class="pi pi-lock" aria-hidden="true" />账号由所属管理部门统一配发，请勿共享登录凭证。</p>
    </UiCard>
  </main>
</template>
