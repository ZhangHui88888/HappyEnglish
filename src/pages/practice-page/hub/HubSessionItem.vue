<script setup lang="ts">
/** One recent session: what was practised, on which day, how well; an unfinished word session continues. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import type { PracticeSession, PracticeSessionKind } from 'src/models/practice';
import { isResumableWordSession, isWordSession } from '../stats/recent-sessions';
import { accuracyOf } from '../stats/stats-values';
import { useStatsFormat } from '../stats/useStatsFormat';

const KIND_ICONS: Record<PracticeSessionKind, string> = {
  chapter: 'pi pi-book',
  review: 'pi pi-replay',
  errors: 'pi pi-times-circle',
  favorites: 'pi pi-bookmark',
  listening: 'pi pi-headphones',
  typing: 'pi pi-desktop',
  drill: 'pi pi-volume-up',
};

const props = defineProps<{ session: PracticeSession }>();
const emit = defineEmits<{ open: [] }>();

const { t } = useI18n();
const { sessionTitle, modeLabel, kindLabel } = usePracticeLabels();
const format = useStatsFormat();

const title = computed(() => sessionTitle(props.session));
/**
 * The mode of a word session or the kind of an activity (left out when the title already names
 * it), the day, and the accuracy once something was answered.
 */
const details = computed(() => {
  const { session } = props;
  const what = isWordSession(session) ? modeLabel(session.mode) : kindLabel(session.kind);
  const ratio = accuracyOf(session.correctItems, session.wrongItems);
  const accuracy =
    ratio === undefined ? '' : t('practice.hub.recent.accuracy', { value: format.percent(ratio) });
  return [what === title.value ? '' : what, format.day(session.localDate), accuracy]
    .filter((part) => part !== '')
    .join(' · ');
});
const resumable = computed(() => isResumableWordSession(props.session));
</script>

<template>
  <li class="hub-session" :data-session="session.id">
    <i class="hub-session__icon" :class="KIND_ICONS[session.kind]" aria-hidden="true" />
    <div class="hub-session__body">
      <span class="hub-session__title">{{ title }}</span>
      <span class="hub-session__details">{{ details }}</span>
    </div>
    <Button
      v-if="resumable"
      class="hub-session__resume"
      size="small"
      text
      icon="pi pi-arrow-right"
      icon-pos="right"
      :label="t('practice.common.actions.continue')"
      :aria-label="t('practice.hub.recent.resume', { title })"
      @click="emit('open')"
    />
  </li>
</template>

<style scoped>
.hub-session {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.65rem 0.25rem;
}

.hub-session + .hub-session {
  border-top: 1px solid var(--white-opacity-6);
}

.hub-session__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 2rem;
  aspect-ratio: 1;
  color: var(--ui-accent);
  font-size: 0.9rem;
  background: var(--white-opacity-5);
  border-radius: 50%;
}

.hub-session__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.1rem;
  min-width: 0;
}

.hub-session__title {
  overflow: hidden;
  font-size: 0.88rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Lines break between the parts ("mode · day · accuracy"), not inside a word, also in CJK. */
.hub-session__details {
  color: var(--ui-muted);
  font-size: 0.76rem;
  line-height: 1.4;
  word-break: keep-all;
  overflow-wrap: anywhere;
}

.hub-session__resume {
  flex: none;
  white-space: nowrap;
}
</style>
