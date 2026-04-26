<script setup>
import { computed, watch } from 'vue';
import {
  boardUiState,
  PRIORITY_META,
  STATUS_META,
  closeDrawer,
  getSelectedDemandForUi,
  handleLifecycleAction,
  requestSolutionExecution,
} from '../demandBoard.js';

const selectedDemand = computed(() => getSelectedDemandForUi());

watch(selectedDemand, (demand) => {
  if (!demand) {
    closeDrawer();
  }
});

function isLifecycleDisabled(status) {
  return selectedDemand.value?.status === status;
}

function isSolutionDisabled() {
  return !selectedDemand.value || (selectedDemand.value.status !== 'confirmed' && selectedDemand.value.status !== 'completed');
}
</script>

<template>
  <aside class="drawer" :class="{ open: boardUiState.detailDrawerOpen }" :aria-hidden="String(!boardUiState.detailDrawerOpen)">
    <div class="drawer-scrim" @click="closeDrawer"></div>
    <section class="drawer-panel">
      <header class="drawer-header">
        <div>
          <p class="section-kicker">需求详情</p>
          <h2>{{ selectedDemand?.title || '请选择一张需求卡片' }}</h2>
        </div>
        <button class="icon-btn" aria-label="关闭详情" @click="closeDrawer">×</button>
      </header>

      <div v-if="selectedDemand" class="drawer-content">
        <section class="detail-block">
          <div class="detail-topline">
            <span class="status-pill">{{ STATUS_META[selectedDemand.status].label }}</span>
            <span class="priority-badge" :class="PRIORITY_META[selectedDemand.priority].className">
              {{ PRIORITY_META[selectedDemand.priority].label }}
            </span>
            <span class="confidence-pill">置信度 {{ selectedDemand.confidence.toFixed(2) }}</span>
          </div>
          <p class="detail-summary">{{ selectedDemand.summary }}</p>
          <dl class="detail-grid">
            <div>
              <dt>识别时间</dt>
              <dd>{{ selectedDemand.identifiedAt }}</dd>
            </div>
            <div>
              <dt>类别</dt>
              <dd>{{ selectedDemand.category }}</dd>
            </div>
            <div>
              <dt>建议动作</dt>
              <dd>{{ selectedDemand.decisionHint }}</dd>
            </div>
            <div>
              <dt>权限模式</dt>
              <dd>{{ selectedDemand.permissionMode }}</dd>
            </div>
          </dl>
        </section>

        <section class="detail-block">
          <div class="subheading">
            <h3>来源溯源</h3>
            <p>帮助用户理解卡片为何被识别出来。</p>
          </div>
          <div class="evidence-list">
            <article v-for="source in selectedDemand.sources" :key="`${source.sourceName}-${source.capturedAt}`" class="evidence-item">
              <div class="evidence-meta">
                <strong>{{ source.sourceName }}</strong>
                <span class="tag">{{ source.type }}</span>
              </div>
              <p>{{ source.snippet }}</p>
              <div class="card-footer">
                <span>采集时间 {{ source.capturedAt }}</span>
              </div>
            </article>
          </div>
        </section>

        <section class="detail-block">
          <div class="subheading">
            <h3>解决方案建议</h3>
            <p>仅对活跃需求开放执行，涉及修改外部数据时需要再次确认。</p>
          </div>
          <div class="solution-list">
            <article v-for="solution in selectedDemand.solutions" :key="solution.id" class="solution-item">
              <div class="solution-meta">
                <strong>{{ solution.name }}</strong>
                <span class="solution-state">{{ solution.executionStatus }}</span>
              </div>
              <p>{{ solution.description }}</p>
              <div class="badge-row">
                <span class="tag">{{ solution.kind === 'automation' ? '自动化执行' : '手动引导' }}</span>
                <span class="tag">{{ solution.riskLevel }}</span>
                <span class="tag">{{ solution.needsConfirmation ? '执行前确认' : '无需外部授权' }}</span>
              </div>
              <button
                :class="solution.needsConfirmation ? 'primary-btn' : 'ghost-btn'"
                :disabled="isSolutionDisabled()"
                @click="requestSolutionExecution(selectedDemand.id, solution.id)"
              >
                {{ isSolutionDisabled() ? '请先确认需求' : '执行方案' }}
              </button>
            </article>
          </div>
        </section>

        <section class="detail-block">
          <div class="subheading">
            <h3>生命周期管理</h3>
            <p>用户可将活跃需求转为暂缓或忽略。</p>
          </div>
          <div class="action-grid">
            <button class="action-btn primary" :disabled="isLifecycleDisabled('confirmed')" @click="handleLifecycleAction('confirmed')">
              确认需求
            </button>
            <button class="action-btn" :disabled="isLifecycleDisabled('snoozed')" @click="handleLifecycleAction('snoozed')">
              暂缓处理
            </button>
            <button class="action-btn warning" :disabled="isLifecycleDisabled('ignored')" @click="handleLifecycleAction('ignored')">
              忽略需求
            </button>
          </div>
        </section>

        <section class="detail-block">
          <div class="subheading">
            <h3>执行记录</h3>
            <p>保留最近一次处理反馈，帮助闭环追踪。</p>
          </div>
          <div class="history-list">
            <article v-for="entry in selectedDemand.history.slice().reverse()" :key="`${entry.time}-${entry.text}`" class="history-item">
              <strong>{{ entry.time }}</strong>
              <p>{{ entry.text }}</p>
            </article>
          </div>
        </section>
      </div>
    </section>
  </aside>
</template>
