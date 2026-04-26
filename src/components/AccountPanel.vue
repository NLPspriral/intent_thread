<script setup>
import { computed } from 'vue';
import { state } from '../boardStore.js';
import {
  accountUiState,
  closeAccountPanel,
  fetchRemoteDemands,
  getCurrentAccountSettings,
  getAccountPanelInitials,
  getSourceFileName,
  getSourceStatusLabel,
  handleLogout,
  isProfileDirty,
  isAutomationDirty,
  pickSourceFiles,
  removeSourceImportItem,
  saveAccountProfile,
  saveAutomationSettings,
  setActiveAccountSection,
  submitSourceUpload,
} from '../accountSettings.js';

const accountInitials = computed(() => getAccountPanelInitials());
const currentAccountSettings = computed(() => getCurrentAccountSettings());
const isProfileDirtyState = computed(() => isProfileDirty());
const isAutomationDirtyState = computed(() => isAutomationDirty());
const selectedSourceItems = computed(() => accountUiState.sourceDraft.items);
const isUploadingSources = computed(() => state.sourceImport.isUploading);
const uploadedFiles = computed(() =>
  Array.isArray(currentAccountSettings.value.dataSources.uploadedFiles)
    ? currentAccountSettings.value.dataSources.uploadedFiles.slice().reverse()
    : []
);

function feedbackClass(tone) {
  return {
    success: tone === 'success',
  };
}
</script>

<template>
  <aside
    v-if="accountUiState.accountPanelOpen && state.account.isLoggedIn"
    class="account-overlay open"
    aria-hidden="false"
  >
    <div class="drawer-scrim" @click="closeAccountPanel"></div>
    <section class="account-page">
      <div class="account-page-inner">
        <div class="account-header">
          <div>
            <p class="section-kicker">账户设置</p>
          </div>
          <button class="icon-btn" aria-label="关闭账户面板" @click="closeAccountPanel">×</button>
        </div>
        <div class="account-settings-layout">
          <aside class="account-sidebar">
            <div class="account-profile-card">
              <div class="account-avatar">{{ accountInitials }}</div>
              <div class="account-profile-copy">
                <strong>{{ state.account.displayName || 'IntentThread 用户' }}</strong>
                <span>{{ state.account.email || 'name@example.com' }}</span>
              </div>
            </div>

            <div class="settings-nav-group">
              <button
                class="settings-nav-btn"
                :class="{ active: state.account.activeSection === 'config' }"
                type="button"
                @click="setActiveAccountSection('config')"
              >
                账户基础设置
              </button>
              <button
                class="settings-nav-btn"
                :class="{ active: state.account.activeSection === 'sources' }"
                type="button"
                @click="setActiveAccountSection('sources')"
              >
                数据源控制
              </button>
              <button
                class="settings-nav-btn"
                :class="{ active: state.account.activeSection === 'automation' }"
                type="button"
                @click="setActiveAccountSection('automation')"
              >
                自动化权限设置
              </button>
            </div>
          </aside>

          <section class="account-settings-content">
            <section v-show="state.account.activeSection === 'config'" class="settings-section">
              <div class="settings-section-heading">
                <div>
                  <h3>账户基础设置</h3>
                </div>
              </div>

              <label class="field">
                <span>显示名称</span>
                <input v-model="accountUiState.profileDraft.displayName" type="text" placeholder="请输入显示名称" />
              </label>

              <label class="field">
                <span>账户邮箱</span>
                <input :value="state.account.email" type="email" placeholder="name@example.com" readonly />
              </label>

              <div class="account-actions">
                <button class="primary-btn" type="button" :disabled="!isProfileDirtyState" @click="saveAccountProfile">保存资料</button>
                <button class="ghost-btn" type="button" :disabled="accountUiState.isFetchingRemoteDemands" @click="fetchRemoteDemands">
                  {{ accountUiState.isFetchingRemoteDemands ? '获取中...' : '从远端获取需求卡片' }}
                </button>
                <button class="ghost-btn" type="button" @click="handleLogout">退出登录</button>
              </div>

              <p class="form-feedback" :class="feedbackClass(accountUiState.remoteDemandFeedback.tone)" aria-live="polite">
                {{ accountUiState.remoteDemandFeedback.message }}
              </p>
            </section>

            <section v-show="state.account.activeSection === 'sources'" class="settings-section">
              <div class="settings-section-heading">
                <div>
                  <p class="section-kicker">数据源控制</p>
                  <h3>连接与采集范围</h3>
                </div>
              </div>

              <div class="source-import-panel">
                <div class="source-import-copy">
                  <strong>手动导入本地文件作为源数据</strong>
                  <p>点击下方按钮后，可从本地文件系统中选择多个文件作为分析输入。</p>
                </div>

                <div class="source-import-toolbar">
                  <button class="primary-btn" type="button" :disabled="isUploadingSources" @click="pickSourceFiles">
                    {{ isUploadingSources ? '上传中...' : '选择多个文件' }}
                  </button>
                  <button class="ghost-btn" type="button" :disabled="!selectedSourceItems.length" @click="submitSourceUpload">
                    {{ isUploadingSources ? '取消上传' : '提交上传' }}
                  </button>
                </div>

                <section class="source-file-box" aria-label="已选择的本地文件">
                  <div class="source-file-box-header">
                    <span>已选择的本地文件</span>
                    <span class="tag">{{ selectedSourceItems.length }} 个文件</span>
                  </div>

                  <div class="source-file-list">
                    <div v-if="!selectedSourceItems.length" class="source-file-empty">尚未选择本地文件</div>

                    <article v-for="item in selectedSourceItems" :key="item.id" class="source-file-item">
                      <div class="source-file-topline">
                        <div class="source-file-title">
                          <strong :title="item.path">{{ getSourceFileName(item.path) }}</strong>
                          <span :title="item.path">{{ item.path }}</span>
                        </div>

                        <button
                          v-if="!isUploadingSources && item.status === 'idle'"
                          class="source-remove-btn"
                          type="button"
                          aria-label="取消选择该文件"
                          @click="removeSourceImportItem(item.id)"
                        >
                          ×
                        </button>

                        <span v-else class="source-status-chip" :class="item.status">
                          {{ getSourceStatusLabel(item.status) }}
                        </span>
                      </div>

                      <template v-if="isUploadingSources || item.status !== 'idle'">
                        <div class="source-progress" aria-hidden="true">
                          <div class="source-progress-bar" :class="item.status === 'success' ? 'success' : item.status === 'failed' ? 'failed' : ''" :style="{ width: `${item.progress}%` }"></div>
                        </div>
                        <div class="source-file-meta">
                          <span class="source-progress-copy">{{ item.statusText }}</span>
                          <span class="tag">{{ item.progress }}%</span>
                        </div>
                      </template>
                    </article>
                  </div>

                  <p class="form-feedback" :class="feedbackClass(accountUiState.sourceImportFeedback.tone)" aria-live="polite">
                    {{ accountUiState.sourceImportFeedback.message }}
                  </p>
                </section>

                <section class="source-file-box success-box" aria-label="上传成功列表">
                  <div class="source-file-box-header">
                    <span>上传成功列表</span>
                    <span class="tag">{{ uploadedFiles.length }} 条记录</span>
                  </div>

                  <div class="source-file-list">
                    <div v-if="!uploadedFiles.length" class="source-file-empty">暂无上传成功记录</div>

                    <article v-for="record in uploadedFiles" :key="record.id" class="source-file-item success-record">
                      <div class="source-file-topline">
                        <div class="source-file-title">
                          <strong>{{ record.name }}</strong>
                        </div>
                      </div>
                      <div class="source-file-meta">
                        <span class="source-record-time">上传时间 {{ record.uploadedAt }}</span>
                      </div>
                    </article>
                  </div>
                </section>
              </div>
            </section>

            <section v-show="state.account.activeSection === 'automation'" class="settings-section">
              <div class="settings-section-heading">
                <div>
                  <p class="section-kicker">自动化权限设置</p>
                  <h3>工作流执行边界</h3>
                </div>
              </div>

              <label class="field">
                <span>默认执行策略</span>
                <select v-model="accountUiState.automationDraft.mode">
                  <option value="confirm_every_time">每次执行前确认</option>
                  <option value="allow_safe_only">仅允许低风险自动化</option>
                  <option value="manual_only">仅提供建议，不自动执行</option>
                </select>
              </label>

              <label class="source-control-item">
                <div>
                  <strong>外部写入前强制确认</strong>
                  <p>涉及日历、待办、消息发送或第三方平台写入时，始终要求再次确认。</p>
                </div>
                <input v-model="accountUiState.automationDraft.forceExternalConfirm" type="checkbox" />
              </label>

              <div class="permission-grid">
                <label class="source-control-item">
                  <div>
                    <strong>允许创建日历/提醒</strong>
                    <p>允许系统在确认规则下自动创建提醒事项。</p>
                  </div>
                  <input v-model="accountUiState.automationDraft.allowCalendarAutomation" type="checkbox" />
                </label>

                <label class="source-control-item">
                  <div>
                    <strong>允许打开外部链接</strong>
                    <p>允许系统打开比价页、资源页或相关第三方入口。</p>
                  </div>
                  <input v-model="accountUiState.automationDraft.allowBrowserAutomation" type="checkbox" />
                </label>
              </div>

              <div class="account-actions">
                <button class="primary-btn" type="button" :disabled="!isAutomationDirtyState" @click="saveAutomationSettings">
                  更改自动化权限设置
                </button>
              </div>
            </section>
          </section>
        </div>
      </div>
    </section>
  </aside>
</template>
