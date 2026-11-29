<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
import { useMainNavActive, type MainNavTab } from 'src/composables/useMainNavActive';
import { useMainNavDispatch } from 'src/composables/layout/useMainNavDispatch';

type Tab = { id: MainNavTab; icon: string; label: string };

// 内容 → AI 工具 → 应用设置：
//   首页 · 书库   ← 内容入口
//   AI 助手 · AI 模型  ← 核心 AI 功能（把 AI 集群放在中间方便拇指触达）
//   设置         ← 配置入口（帮助已移至顶栏）
const tabs = computed<Tab[]>(() => [
  { id: 'home', icon: 'pi-home', label: t('workbench.home') },
  { id: 'library', icon: 'pi-book', label: t('workbench.library') },
  { id: 'practice', icon: 'pi-pencil', label: t('workbench.practice') },
  { id: 'chat', icon: 'pi-sparkles', label: '月詠' },
  { id: 'ai', icon: 'pi-microchip-ai', label: t('workbench.aiModels') },
  { id: 'settings', icon: 'pi-cog', label: t('workbench.settings') },
]);

const activeTab = useMainNavActive();
const { dispatch: onTabClick } = useMainNavDispatch();
</script>

<template>
  <nav class="mobile-tabbar" :aria-label="t('workbench.mainNavigation')">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      type="button"
      class="tab"
      :class="{ active: activeTab === tab.id }"
      :aria-current="activeTab === tab.id ? 'page' : undefined"
      @click="onTabClick(tab.id)"
    >
      <span class="tab-icon" aria-hidden="true"><i :class="['pi', tab.icon]" /></span>
      <span class="tab-label">{{ tab.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.mobile-tabbar {
  display: flex;
  align-items: stretch;
  padding: 6px 4px calc(env(safe-area-inset-bottom, 0px) + 6px);
  background: rgba(10, 12, 15, 0.88);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  position: relative;
  z-index: 40;
  flex-shrink: 0;
}

.tab {
  flex: 1;
  min-width: 0;
  min-height: 48px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 2px;
  background: transparent;
  border: none;
  cursor: pointer;
  font-family:
    'Noto Sans SC',
    'PingFang SC',
    -apple-system,
    sans-serif;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.2;
  color: rgba(138, 147, 160, 0.95);
  -webkit-tap-highlight-color: transparent;
  transition: color 150ms cubic-bezier(0.4, 0, 0.2, 1);
}

/* 图标外的胶囊：激活项的主要标识，比单纯变色更容易一眼看出当前位置 */
.tab-icon {
  display: grid;
  place-items: center;
  width: 46px;
  height: 26px;
  border-radius: 999px;
  transition:
    background-color 180ms cubic-bezier(0.4, 0, 0.2, 1),
    transform 120ms cubic-bezier(0.4, 0, 0.2, 1);
}

.tab-icon i {
  font-size: 18px;
}

.tab-label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tab:active .tab-icon {
  background: rgb(var(--ui-accent-rgb, 157 187 216) / 10%);
  transform: scale(0.94);
}

.tab.active {
  color: #e9edf5;
  font-weight: 600;
}

.tab.active .tab-icon {
  background: rgb(var(--ui-accent-rgb, 157 187 216) / 18%);
}

.tab.active i {
  color: #a3b7cf;
}

@media (prefers-reduced-motion: reduce) {
  .tab,
  .tab-icon {
    transition: none;
  }
}
</style>
