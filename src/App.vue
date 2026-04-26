<script setup>
import { computed, onMounted } from 'vue';
import { state } from './boardStore.js';
import AccountPanel from './components/AccountPanel.vue';
import BoardWorkspace from './components/BoardWorkspace.vue';
import ConfirmModal from './components/ConfirmModal.vue';
import DetailDrawer from './components/DetailDrawer.vue';
import LoginModal from './components/LoginModal.vue';
import { toggleAccountPanel } from './accountSettings.js';
import { closeAllTransientUi, initDemandBoard, returnToBoardHomeState } from './demandBoard.js';

const accountStatus = computed(() => (state.account.isLoggedIn ? '已登录' : '未登录'));
const accountIdentity = computed(() =>
  state.account.isLoggedIn ? state.account.displayName || '未命名用户' : '点击登录账户'
);
const accountIndicatorClass = computed(() =>
  state.account.isLoggedIn ? 'account-indicator online' : 'account-indicator offline'
);

function handleBrandHome() {
  returnToBoardHomeState();
  closeAllTransientUi();
}

onMounted(() => {
  void initDemandBoard();
});
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <button class="brand-mark" type="button" aria-label="返回需求看板" @click="handleBrandHome">
        <span class="brand-script">IntentThread</span>
        <span class="brand-subtitle">需求看板</span>
      </button>

      <div class="account-shell">
        <button class="account-trigger" type="button" aria-label="打开账户状态栏" @click="toggleAccountPanel">
          <span class="account-copy">
            <strong>{{ accountStatus }}</strong>
            <span>{{ accountIdentity }}</span>
          </span>
          <span :class="accountIndicatorClass"></span>
        </button>
      </div>
    </header>

    <BoardWorkspace />
  </div>

  <AccountPanel />
  <LoginModal />
  <ConfirmModal />
  <DetailDrawer />
</template>
