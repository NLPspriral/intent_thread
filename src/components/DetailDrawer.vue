<script setup>
import { computed, watch } from 'vue';
import MarkdownIt from 'markdown-it';
import { full as markdownItEmoji } from 'markdown-it-emoji';
import {
  boardUiState,
  PRIORITY_META,
  STATUS_META,
  closeDrawer,
  getSelectedDemandForUi,
  handleLifecycleAction,
  requestSolutionExecution,
} from '../demandBoard.js';

const markdownRenderer = new MarkdownIt({
  html: false,
  breaks: true,
  linkify: true,
  typographer: true,
}).use(markdownItEmoji);

const selectedDemand = computed(() => getSelectedDemandForUi());
const renderedSolutionContent = computed(() => renderMarkdown(selectedDemand.value?.solutionContent || ''));
const selectedDemandStatus = computed(() => selectedDemand.value?.status ?? '');
const isSolutionDisabledState = computed(
  () => !selectedDemand.value || (selectedDemandStatus.value !== 'confirmed' && selectedDemandStatus.value !== 'completed')
);
const reversedHistory = computed(() => selectedDemand.value?.history.slice().reverse() ?? []);

watch(selectedDemand, (demand) => {
  if (!demand) {
    closeDrawer();
  }
});

function renderMarkdown(markdown) {
  const source = String(markdown || '').trim();
  return source ? markdownRenderer.render(source) : '';
}
</script>

<template>
  <aside v-if="boardUiState.detailDrawerOpen" class="drawer open" aria-hidden="false">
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
              </div>
              <p>{{ source.snippet }}</p>
              <div class="card-footer">
                <span>采集时间 {{ source.capturedAt }}</span>
              </div>
            </article>
          </div>
        </section>

        <section v-if="selectedDemand.solutions?.length || selectedDemand.solutionContent" class="detail-block">
          <div class="subheading">
            <h3>解决方案建议</h3>
            <p>仅对活跃需求开放执行，涉及修改外部数据时需要再次确认。</p>
          </div>
          <article v-if="selectedDemand.solutionContent" class="solution-item markdown-solution">
            <div class="solution-meta">
              <strong>远端解决方案建议</strong>
            </div>
            <div class="solution-markdown" v-html="renderedSolutionContent"></div>
          </article>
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
                :disabled="isSolutionDisabledState"
                @click="requestSolutionExecution(selectedDemand.id, solution.id)"
              >
                {{ isSolutionDisabledState ? '请先确认需求' : '执行方案' }}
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
            <button class="action-btn primary" :disabled="selectedDemandStatus === 'confirmed'" @click="handleLifecycleAction('confirmed')">
              确认需求
            </button>
            <button class="action-btn" :disabled="selectedDemandStatus === 'snoozed'" @click="handleLifecycleAction('snoozed')">
              暂缓处理
            </button>
            <button class="action-btn warning" :disabled="selectedDemandStatus === 'ignored'" @click="handleLifecycleAction('ignored')">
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
            <article v-for="entry in reversedHistory" :key="`${entry.time}-${entry.text}`" class="history-item">
              <strong>{{ entry.time }}</strong>
              <p>{{ entry.text }}</p>
            </article>
          </div>
        </section>
      </div>
    </section>
  </aside>
</template>
