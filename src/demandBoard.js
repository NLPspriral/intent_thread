import { reactive } from 'vue';
import { closeAllAccountUi, initAccountStore } from './accountSettings.js';
import { nowLabel, persistBoardState, state } from './boardStore.js';

export const STATUS_META = {
  pending: { label: '待处理', board: '待处理' },
  confirmed: { label: '活跃', board: '活跃' },
  snoozed: { label: '暂缓', board: '暂缓' },
  completed: { label: '已完成', board: '已完成' },
  ignored: { label: '已忽略', board: '已忽略' },
  deleted: { label: '已删除', board: '已删除' },
};

export const PRIORITY_META = {
  high: { label: '高优先级', weight: 3, className: 'high' },
  medium: { label: '中优先级', weight: 2, className: 'medium' },
  low: { label: '低优先级', weight: 1, className: 'low' },
};

export const boardUiState = reactive({
  detailDrawerOpen: false,
  confirmModalOpen: false,
});

let initialized = false;

export async function initDemandBoard() {
  if (initialized) return;

  await initAccountStore();
  initialized = true;
}

export function resetFilters() {
  state.filters = {
    status: 'confirmed',
    priority: 'all',
    sort: 'priority',
    threshold: 0.7,
  };
}

export function returnToBoardHomeState() {
  state.currentView = 'list';
  resetFilters();
}

export function getFilteredDemands() {
  const filtered = state.demands.filter((demand) => {
    if (demand.status === 'deleted') return false;
    if (demand.confidence < state.filters.threshold) return false;
    if (state.filters.status !== 'all' && demand.status !== state.filters.status) return false;
    return true;
  });

  return filtered.sort((left, right) => {
    if (state.filters.sort === 'confidence') {
      return right.confidence - left.confidence;
    }

    if (state.filters.sort === 'time') {
      return right.identifiedAt.localeCompare(left.identifiedAt);
    }

    return PRIORITY_META[right.priority].weight - PRIORITY_META[left.priority].weight;
  });
}

export function ensureSelectedDemandVisible(visibleDemands = getFilteredDemands()) {
  const selectedVisible = visibleDemands.some((item) => item.id === state.selectedId);
  if (!selectedVisible) {
    state.selectedId = visibleDemands[0]?.id ?? null;
  }
}

export function getVisibleDemandSelection(visibleDemands = getFilteredDemands()) {
  return visibleDemands.some((item) => item.id === state.selectedId) ? state.selectedId : visibleDemands[0]?.id ?? null;
}

export function getMetricsCards(visibleDemands = getFilteredDemands()) {
  const activeDemands = state.demands.filter((item) => item.status !== 'deleted');
  const confirmedDemands = state.demands.filter((item) => item.status === 'confirmed');

  return [
    {
      value: visibleDemands.filter((item) => item.status === 'pending').length,
      label: '待处理卡片',
    },
    {
      value: confirmedDemands.length,
      label: '当前所有活跃需求',
    },
    {
      value: visibleDemands.filter((item) => item.priority === 'high').length,
      label: '高优先级需求',
    },
    {
      value: `${Math.round(
        (activeDemands.reduce((sum, item) => sum + item.confidence, 0) / Math.max(activeDemands.length, 1)) * 100
      )}%`,
      label: '平均置信度',
    },
  ];
}

export function getBoardColumns(visibleDemands = getFilteredDemands()) {
  return ['pending', 'confirmed', 'snoozed', 'completed', 'ignored'].map((status) => ({
    status,
    title: STATUS_META[status].board,
    demands: visibleDemands.filter((demand) => demand.status === status),
  }));
}

export function getSelectedDemand() {
  return state.demands.find((item) => item.id === state.selectedId && item.status !== 'deleted') ?? null;
}

export function openDemandDetail(id) {
  state.selectedId = id;
  boardUiState.detailDrawerOpen = true;
}

export function closeDrawer() {
  boardUiState.detailDrawerOpen = false;
}

export async function handleLifecycleAction(action) {
  const demand = state.demands.find((item) => item.id === state.selectedId);
  if (!demand) return;

  if (action === 'ignored') {
    demand.status = 'ignored';
    demand.history.push({
      time: nowLabel(),
      text: '用户选择忽略该需求，系统将不再推动其进入主工作流。',
    });
  } else if (action === 'snoozed') {
    demand.status = 'snoozed';
    demand.history.push({
      time: nowLabel(),
      text: '用户将需求标记为暂缓，后续不在主页面展示。',
    });
  } else if (action === 'confirmed') {
    demand.status = 'confirmed';
    demand.history.push({
      time: nowLabel(),
      text: '用户确认该需求有效，已进入主页面与解决方案阶段。',
    });
  }

  await persistBoardState();
}

export function requestSolutionExecution(demandId, solutionId) {
  const demand = state.demands.find((item) => item.id === demandId);
  const solution = demand?.solutions.find((item) => item.id === solutionId);
  if (!demand || !solution) return;

  if (solution.needsConfirmation) {
    state.pendingExecution = { demandId, solutionId };
    boardUiState.confirmModalOpen = true;
    return;
  }

  void runSolutionExecution(demand, solution);
}

export function closeModal() {
  state.pendingExecution = null;
  boardUiState.confirmModalOpen = false;
}

export async function confirmExecution() {
  if (!state.pendingExecution) return;

  const demand = state.demands.find((item) => item.id === state.pendingExecution.demandId);
  const solution = demand?.solutions.find((item) => item.id === state.pendingExecution.solutionId);
  if (demand && solution) {
    await runSolutionExecution(demand, solution);
  }
  closeModal();
}

async function runSolutionExecution(demand, solution) {
  solution.executionStatus = '执行成功';
  demand.status = 'completed';
  demand.history.push({
    time: nowLabel(),
    text: `已执行方案“${solution.name}”，系统将需求状态更新为“已完成”。`,
  });
  await persistBoardState();
}

export function getPendingSolutionContext() {
  if (!state.pendingExecution) return null;

  const demand = state.demands.find((item) => item.id === state.pendingExecution.demandId);
  const solution = demand?.solutions.find((item) => item.id === state.pendingExecution.solutionId);
  if (!demand || !solution) return null;

  return {
    title: `确认执行“${solution.name}”？`,
    description: `${solution.description} 该操作会模拟写入外部服务，符合“执行前确认”的业务规则。`,
  };
}

export function closeAllTransientUi() {
  closeAllAccountUi();
  boardUiState.detailDrawerOpen = false;
  boardUiState.confirmModalOpen = false;
  state.pendingExecution = null;
}

export function getSelectedDemandForUi() {
  return getSelectedDemand();
}
