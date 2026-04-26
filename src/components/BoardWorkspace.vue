<script setup>
import { computed, watch } from 'vue';
import {
  PRIORITY_META,
  STATUS_META,
  ensureSelectedDemandVisible,
  getBoardColumns,
  getFilteredDemands,
  getMetricsCards,
  openDemandDetail,
  resetFilters,
} from '../demandBoard.js';
import { state } from '../boardStore.js';

const filteredDemands = computed(() => {
  return getFilteredDemands();
});

const metricCards = computed(() => getMetricsCards(filteredDemands.value));
const boardColumns = computed(() => getBoardColumns(filteredDemands.value));
const statusOptions = Object.entries(STATUS_META).filter(([status]) => status !== 'deleted');
const emptyState = computed(() =>
  state.account.isLoggedIn
    ? {
        title: '当前筛选条件下没有需求卡片',
        description: '可以调整状态或置信度阈值，重新查看系统识别结果。',
      }
    : {
        title: '当前未登录，需求看板为空',
        description: '登录后即可查看该账户对应的需求卡片与处理记录。',
      }
);

watch(
  filteredDemands,
  (visibleDemands) => {
    ensureSelectedDemandVisible(visibleDemands);
  },
  { immediate: true }
);

function openDemand(id) {
  openDemandDetail(id);
}

function handleResetFilters() {
  resetFilters();
}
</script>

<template>
  <section class="metrics-strip">
    <div class="hero-metrics">
      <article v-for="card in metricCards" :key="card.label" class="metric-card">
        <strong>{{ card.value }}</strong>
        <span>{{ card.label }}</span>
      </article>
    </div>
  </section>

  <main class="workspace">
    <section class="panel controls-panel">
      <div class="section-heading">
        <div>
          <p class="section-kicker">看板控制</p>
          <h2>筛选与排序</h2>
        </div>
        <button class="ghost-btn" type="button" @click="handleResetFilters">重置</button>
      </div>

      <div class="controls-grid">
        <label class="field">
          <span>状态</span>
          <select v-model="state.filters.status">
            <option value="all">全部状态</option>
            <option v-for="[status, meta] in statusOptions" :key="status" :value="status">
              {{ meta.label }}
            </option>
          </select>
        </label>

        <label class="field">
          <span>排序方式</span>
          <select v-model="state.filters.sort">
            <option value="priority">优先级优先</option>
            <option value="time">最新识别</option>
            <option value="confidence">置信度最高</option>
          </select>
        </label>

        <label class="field range-field">
          <span>置信度阈值 <strong>{{ state.filters.threshold.toFixed(2) }}</strong></span>
          <input v-model.number="state.filters.threshold" type="range" min="0.5" max="0.95" step="0.05" />
        </label>
      </div>
    </section>

    <section class="panel board-panel">
      <div class="section-heading">
        <div>
          <p class="section-kicker">需求看板</p>
          <h2>需求总览</h2>
        </div>
        <div class="view-switch">
          <button
            class="view-btn"
            :class="{ active: state.currentView === 'list' }"
            type="button"
            @click="state.currentView = 'list'"
          >
            列表视图
          </button>
          <button
            class="view-btn"
            :class="{ active: state.currentView === 'board' }"
            type="button"
            @click="state.currentView = 'board'"
          >
            看板视图
          </button>
        </div>
      </div>

      <div class="board-container" :class="`${state.currentView}-view`">
        <template v-if="filteredDemands.length">
          <div v-if="state.currentView === 'list'" class="card-list">
            <article
              v-for="demand in filteredDemands"
              :key="demand.id"
              class="demand-card"
              :class="{ selected: state.selectedId === demand.id }"
              tabindex="0"
              @click="openDemand(demand.id)"
              @keydown.enter.prevent="openDemand(demand.id)"
              @keydown.space.prevent="openDemand(demand.id)"
            >
              <div class="card-top">
                <span class="status-pill">{{ STATUS_META[demand.status].label }}</span>
                <span class="confidence-pill">置信度 {{ demand.confidence.toFixed(2) }}</span>
              </div>
              <h3 class="card-title">{{ demand.title }}</h3>
              <p class="card-summary">{{ demand.summary }}</p>
              <div class="badge-row">
                <span class="priority-badge" :class="PRIORITY_META[demand.priority].className">
                  {{ PRIORITY_META[demand.priority].label }}
                </span>
                <span class="tag">{{ demand.category }}</span>
                <span class="tag">{{ demand.sources[0]?.sourceName }}</span>
              </div>
              <div class="card-footer">
                <span>识别时间 {{ demand.identifiedAt }}</span>
                <span>{{ demand.sources.length }} 个来源片段</span>
              </div>
            </article>
          </div>

          <template v-else>
            <section v-for="column in boardColumns" :key="column.status" class="board-column">
              <h3>
                {{ column.title }}
                <span class="board-column-count">{{ column.demands.length }}</span>
              </h3>

              <p v-if="!column.demands.length" class="card-summary">当前没有卡片。</p>

              <article
                v-for="demand in column.demands"
                :key="demand.id"
                class="demand-card"
                :class="{ selected: state.selectedId === demand.id }"
                tabindex="0"
                @click="openDemand(demand.id)"
                @keydown.enter.prevent="openDemand(demand.id)"
                @keydown.space.prevent="openDemand(demand.id)"
              >
                <div class="card-top">
                  <span class="status-pill">{{ STATUS_META[demand.status].label }}</span>
                  <span class="confidence-pill">置信度 {{ demand.confidence.toFixed(2) }}</span>
                </div>
                <h3 class="card-title">{{ demand.title }}</h3>
                <p class="card-summary">{{ demand.summary }}</p>
                <div class="badge-row">
                  <span class="priority-badge" :class="PRIORITY_META[demand.priority].className">
                    {{ PRIORITY_META[demand.priority].label }}
                  </span>
                  <span class="tag">{{ demand.category }}</span>
                  <span class="tag">{{ demand.sources[0]?.sourceName }}</span>
                </div>
                <div class="card-footer">
                  <span>识别时间 {{ demand.identifiedAt }}</span>
                  <span>{{ demand.sources.length }} 个来源片段</span>
                </div>
              </article>
            </section>
          </template>
        </template>

        <div v-else class="empty-state">
          <h3>{{ emptyState.title }}</h3>
          <p>{{ emptyState.description }}</p>
        </div>
      </div>
    </section>
  </main>
</template>
