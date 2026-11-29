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
      <span class="brand-mark" aria-hidden="true">云</span>
      <h1>云南省企业就业失业<br />数据采集系统</h1>
      <ol class="login-flow" aria-label="业务流程">
        <li><i class="pi pi-file-edit" aria-hidden="true" />企业填报</li>
        <li><i class="pi pi-check-square" aria-hidden="true" />市级审核</li>
        <li><i class="pi pi-chart-bar" aria-hidden="true" />省级汇总与分析</li>
      </ol>
    </section>
    <UiCard class="login-card" shadow="never">
      <div class="login-card__header">
        <div>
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
    </UiCard>
  </main>
</template>
