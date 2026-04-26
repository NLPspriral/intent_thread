<script setup>
import { computed } from 'vue';
import { boardUiState, closeModal, confirmExecution, getPendingSolutionContext } from '../demandBoard.js';

const pendingContext = computed(() => getPendingSolutionContext());
</script>

<template>
  <div class="modal" :class="{ open: boardUiState.confirmModalOpen }" :aria-hidden="String(!boardUiState.confirmModalOpen)">
    <div class="modal-scrim" @click="closeModal"></div>
    <section class="modal-panel">
      <p class="section-kicker">执行前确认</p>
      <h2>{{ pendingContext?.title || '确认执行该操作？' }}</h2>
      <p class="modal-text">{{ pendingContext?.description || '' }}</p>
      <div class="modal-actions">
        <button class="ghost-btn" @click="closeModal">取消</button>
        <button class="primary-btn" @click="confirmExecution">确认执行</button>
      </div>
    </section>
  </div>
</template>
