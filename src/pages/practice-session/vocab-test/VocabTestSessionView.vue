<script setup lang="ts">
/**
 * Vocabulary test session (`/practice/session/vocab-test?test=<id>`). A missing or malformed
 * test id is a test that does not exist; a valid one runs the test.
 */
import { useRoute } from 'vue-router';
import PracticeSessionShell from 'src/components/practice/PracticeSessionShell.vue';
import { usePracticeLabels } from 'src/composables/practice/shared/usePracticeLabels';
import { usePracticeNavigation } from 'src/composables/practice/shared/usePracticeNavigation';
import VocabTestNotFound from './VocabTestNotFound.vue';
import VocabTestSession from './VocabTestSession.vue';

/** At most 15 digits, like the server's id validation. */
const TEST_ID = /^\d{1,15}$/;

/** `?test=<id>`: a positive integer, anything else is `undefined`. */
function parseTestId(value: unknown): number | undefined {
  if (typeof value !== 'string' || !TEST_ID.test(value)) return undefined;
  const id = Number(value);
  return id > 0 ? id : undefined;
}

const route = useRoute();
const { exitSession } = usePracticeNavigation();
const { sectionLabel } = usePracticeLabels();

// The session page re-creates this view when the query changes, so reading it once is enough.
const testId = parseTestId(route.query.test);
</script>

<template>
  <VocabTestSession v-if="testId !== undefined" :test-id="testId" />
  <PracticeSessionShell
    v-else
    :title="sectionLabel('vocab-test')"
    :progress="0"
    @exit="exitSession('vocab-test')"
  >
    <VocabTestNotFound />
  </PracticeSessionShell>
</template>
