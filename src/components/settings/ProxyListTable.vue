<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
/**
 * 代理设置 · 代理列表 DataTable（拖拽排序 + 测试 / 编辑 / 删除）。
 * 从 ProxySettingsTab 抽出以降低其模板复杂度。状态来自 injectProxySettings()。
 */
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Button from 'primevue/button';
import { injectProxySettings } from 'src/composables/settings/useProxySettings';

const s = injectProxySettings();
</script>

<template>
  <div class="proxy-table-wrapper">
    <DataTable
      :value="s.proxyList.value"
      :paginator="false"
      class="proxy-data-table text-xs"
      tableStyle="min-width: 44rem"
      row-reorder
      @row-reorder="s.onRowReorder"
    >
      <Column
        :row-reorder-header="t('workbench.reorder')"
        :row-reorder="true"
        style="width: 3rem"
      />
      <Column field="name" :header="t('workbench.name')" class="text-xs">
        <template #body="{ data }">
          <span class="font-medium">{{ data.name }}</span>
        </template>
      </Column>
      <Column field="url" header="URL" class="text-xs">
        <template #body="{ data }">
          <span class="text-moon/70 text-xs break-all">{{ data.url }}</span>
        </template>
      </Column>
      <Column field="description" :header="t('workbench.description')" class="text-xs">
        <template #body="{ data }">
          <span v-if="data.description" class="text-xs text-moon/60">{{ data.description }}</span>
          <span v-else class="text-xs text-moon/40 italic">{{ t('workbench.noDescription') }}</span>
        </template>
      </Column>
      <Column :header="t('workbench.actions')" class="text-xs" style="width: 150px">
        <template #body="{ data }">
          <div class="flex gap-1 flex-nowrap">
            <Button
              icon="pi pi-send"
              size="small"
              severity="info"
              text
              rounded
              :aria-label="t('workbench.testProxy')"
              :title="t('workbench.testProxy')"
              :loading="s.isTestingProxy(data.id)"
              :disabled="s.isTestingProxy(data.id)"
              @click="s.testProxy(data)"
            />
            <Button
              icon="pi pi-pencil"
              size="small"
              severity="secondary"
              text
              rounded
              :aria-label="t('workbench.edit')"
              :title="t('workbench.edit')"
              @click="s.openEditProxyDialog(data)"
            />
            <Button
              icon="pi pi-trash"
              size="small"
              severity="danger"
              text
              rounded
              :aria-label="t('workbench.delete')"
              :title="t('workbench.delete')"
              @click="s.deleteProxy(data.id)"
            />
          </div>
        </template>
      </Column>
    </DataTable>
  </div>
</template>
