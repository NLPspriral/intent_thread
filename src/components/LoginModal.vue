<script setup>
import { EXAMPLE_ACCOUNTS } from '../exampleInfo.js';
import { accountUiState, closeLoginModal, submitLogin } from '../accountSettings.js';

const primaryExampleAccountEmail = EXAMPLE_ACCOUNTS[0]?.email ?? 'root@example';

function feedbackClass() {
  return {
    success: accountUiState.loginForm.feedbackTone === 'success',
  };
}
</script>

<template>
  <div v-if="accountUiState.loginModalOpen" class="modal open" aria-hidden="false">
    <div class="modal-scrim" @click="closeLoginModal"></div>
    <section class="modal-panel login-panel">
      <div class="account-header">
        <div>
          <p class="section-kicker">账户登录</p>
          <h2>用户未登录</h2>
        </div>
        <button class="icon-btn" aria-label="关闭登录窗口" @click="closeLoginModal">×</button>
      </div>

      <p class="account-hint">登录后可同步查看与管理个人需求工作区。演示账户已预置为 {{ primaryExampleAccountEmail }}。</p>

      <div class="account-view">
        <label class="field">
          <span>账户邮箱</span>
          <input v-model="accountUiState.loginForm.email" type="email" placeholder="name@example.com" />
        </label>

        <label class="field">
          <span>密码</span>
          <input v-model="accountUiState.loginForm.password" type="password" placeholder="请输入密码" @keydown.enter="submitLogin" />
        </label>

        <p class="form-feedback" :class="feedbackClass()" aria-live="polite">
          {{ accountUiState.loginForm.feedback }}
        </p>
        <button class="primary-btn" type="button" :disabled="accountUiState.loginForm.isSubmitting" @click="submitLogin">
          {{ accountUiState.loginForm.isSubmitting ? '校验中...' : '登录账户' }}
        </button>
      </div>
    </section>
  </div>
</template>
