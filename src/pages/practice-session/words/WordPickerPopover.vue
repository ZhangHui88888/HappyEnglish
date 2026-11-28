<script setup lang="ts">
/**
 * A toolbar button that opens a popover (the mode and chapter switchers). Esc closes the
 * popover before it can reach the immersive shell (shared overlay close stack); while it is
 * open the session's automatic moves wait.
 */
import { ref } from 'vue';
import Button from 'primevue/button';
import Popover from 'primevue/popover';
import { useSessionHold } from 'src/composables/practice/sessions/useSessionHold';
import { useOverlayCloseStack } from 'src/composables/useOverlayCloseStack';

withDefaults(
  defineProps<{
    icon: string;
    label: string;
    /** Visible text beside the icon on wide screens. */
    text?: string | undefined;
    disabled?: boolean | undefined;
  }>(),
  { text: '', disabled: false },
);
const emit = defineEmits<{ open: [] }>();

const popover = ref<InstanceType<typeof Popover> | null>(null);
const open = ref(false);

function toggle(event: Event): void {
  popover.value?.toggle(event);
}

function hide(): void {
  popover.value?.hide();
}

function onShow(): void {
  open.value = true;
  emit('open');
}

useOverlayCloseStack({ isOpen: open, onClose: hide });
useSessionHold(open);
defineExpose({ hide });
</script>

<template>
  <Button
    v-tooltip.bottom="label"
    :icon="icon"
    :label="text"
    text
    rounded
    size="small"
    class="word-picker-popover__trigger"
    :aria-label="label"
    aria-haspopup="dialog"
    :aria-expanded="open"
    :disabled="disabled"
    @click="toggle"
  />
  <Popover ref="popover" class="word-picker-popover" @show="onShow" @hide="open = false">
    <slot />
  </Popover>
</template>

<style scoped>
.word-picker-popover__trigger {
  color: var(--ui-muted);
}

@media (max-width: 640px) {
  .word-picker-popover__trigger :deep(.p-button-label) {
    display: none;
  }
}
</style>
