<script setup lang="ts">
/** The walkman's own preferences, at hand under the player: loop the list, pause between words. */
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import ToggleSwitch from 'primevue/toggleswitch';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import SettingsNumber from '../../shared/settings/SettingsNumber.vue';

const { t } = useI18n();
const store = usePracticePreferencesStore();
const uid = useId();
const loopId = `${uid}-loop`;
const gapId = `${uid}-gap`;

function setLoop(loop: boolean): void {
  store.update('walkman', { loop });
}

function setGap(gapSeconds: number): void {
  store.update('walkman', { gapSeconds });
}

/**
 * A click on − / + leaves the focus in the number field, where no walkman shortcut works:
 * hand it back to the page (typing a number keeps the focus where it is).
 */
function releaseFocus(event: MouseEvent): void {
  const step = event.target instanceof Element && event.target.closest('button') !== null;
  const focused = document.activeElement;
  if (step && focused instanceof HTMLElement && event.currentTarget instanceof Element) {
    if (event.currentTarget.contains(focused)) focused.blur();
  }
}
</script>

<template>
  <div class="walkman-options">
    <div class="walkman-options__item">
      <ToggleSwitch
        :input-id="loopId"
        :model-value="store.preferences.walkman.loop"
        @update:model-value="setLoop"
      />
      <label :for="loopId">{{ t('practice.settings.walkman.loop') }}</label>
    </div>
    <div class="walkman-options__item" @mouseup="releaseFocus">
      <label :for="gapId">{{ t('practice.settings.walkman.gap') }}</label>
      <SettingsNumber
        :model-value="store.preferences.walkman.gapSeconds"
        :range="PRACTICE_LIMITS.walkmanGapSeconds"
        :input-id="gapId"
        @update:model-value="setGap"
      />
    </div>
  </div>
</template>

<style scoped>
.walkman-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.75rem 2rem;
}

.walkman-options__item {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  color: rgb(var(--ui-ink));
  font-size: 0.88rem;
}
</style>
