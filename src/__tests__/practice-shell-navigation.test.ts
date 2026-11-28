import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import {
  usePracticeNavigation,
  type PracticeNavigation,
} from 'src/composables/practice/shared/usePracticeNavigation';
import { useMainNavActive } from 'src/composables/useMainNavActive';
import { PracticeApi } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { makeWordSessionState } from './practice-fixtures';
import { mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

let mounted: MountedPractice | undefined;
afterEach(() => mounted?.unmount());
// A block body: a function returned from beforeEach would be run as the test's teardown.
beforeEach(() => {
  vi.mocked(PracticeApi.startSession).mockReset();
});

function navigationAt(path = '/practice'): PracticeNavigation {
  let navigation: PracticeNavigation | undefined;
  const Probe = defineComponent({
    setup() {
      navigation = usePracticeNavigation();
      return () => h('div');
    },
  });
  mounted = mountPractice(Probe, { route: { path } });
  if (!navigation) throw new Error('navigation not created');
  return navigation;
}

const pushedUrls = (): unknown[] => mounted?.push.mock.calls.map((call) => call[0]) ?? [];

describe('usePracticeNavigation', () => {
  it('opens views and books', () => {
    const navigation = navigationAt();
    navigation.openView('hub');
    navigation.openView('stats', { range: '30' });
    navigation.openBook(5);
    expect(pushedUrls()).toEqual(['/practice', '/practice/stats?range=30', '/practice/books/5']);
  });

  it('starts a word session with the clock and the preferences, then opens it', async () => {
    const navigation = navigationAt();
    const store = usePracticePreferencesStore();
    store.update('answer', { shuffle: true });
    store.update('review', { dailyLimit: 60 });
    store.setLastWordMode('recall');
    vi.mocked(PracticeApi.startSession).mockResolvedValue(
      makeWordSessionState(2, { session: { ...makeWordSessionState().session, id: 42 } }),
    );

    await navigation.startWordSession({ kind: 'chapter', bookId: 1, chapterId: 3 });

    const input = vi.mocked(PracticeApi.startSession).mock.calls[0]?.[0];
    expect(input).toMatchObject({
      kind: 'chapter',
      bookId: 1,
      chapterId: 3,
      mode: 'recall',
      shuffle: true,
      dailyLimit: 60,
    });
    expect(input?.localDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(pushedUrls()).toEqual(['/practice/session/words?session=42']);
  });

  it('runs a review as dictation when the last mode was walkman', async () => {
    const navigation = navigationAt();
    usePracticePreferencesStore().setLastWordMode('walkman');
    vi.mocked(PracticeApi.startSession).mockResolvedValue(makeWordSessionState());
    await navigation.startWordSession({ kind: 'review' });
    expect(vi.mocked(PracticeApi.startSession).mock.calls[0]?.[0].mode).toBe('dictation');
  });

  it('rejects and stays put when the session cannot be created', async () => {
    const navigation = navigationAt();
    vi.mocked(PracticeApi.startSession).mockRejectedValue(new Error('no words'));
    await expect(navigation.startWordSession({ kind: 'errors' })).rejects.toThrow('no words');
    expect(pushedUrls()).toEqual([]);
  });

  it('builds the session URLs of the spec', () => {
    const navigation = navigationAt();
    navigation.openListening({ materialId: 7, mode: 'dictation', from: 3 });
    navigation.openListening({ mode: 'dictation', scope: 'errors' });
    navigation.openTyping({ source: 'chapter', mode: 'game', bookId: 1, chapterId: 2 });
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    navigation.openDrill('numbers', 20);
    vi.mocked(Math.random).mockRestore();
    navigation.openVocabTest(9);
    expect(pushedUrls()).toEqual([
      '/practice/session/listening?material=7&mode=dictation&from=3',
      '/practice/session/listening?scope=errors&mode=dictation',
      '/practice/session/typing?source=chapter&mode=game&book=1&chapter=2',
      '/practice/session/drill?type=numbers&count=20&seed=1073741824',
      '/practice/session/vocab-test?test=9',
    ]);
  });

  it('replaces the history entry when asked', () => {
    const navigation = navigationAt('/practice/session/listening?material=7&mode=marking');
    const replace = vi.spyOn(mounted!.router, 'replace');
    navigation.openListening(
      { materialId: 7, mode: 'marking', scope: 'review' },
      { replace: true },
    );
    expect(replace).toHaveBeenCalledWith(
      '/practice/session/listening?material=7&mode=marking&scope=review',
    );
    expect(pushedUrls()).toEqual([]);
  });

  it('replaces the history entry for a view when asked', () => {
    const navigation = navigationAt('/practice/books/12');
    const replace = vi.spyOn(mounted!.router, 'replace');
    navigation.openView('books', undefined, { replace: true });
    expect(replace).toHaveBeenCalledWith('/practice/books');
    expect(pushedUrls()).toEqual([]);
  });

  it('leaves a session for the fallback view when there is no history', () => {
    const navigation = navigationAt('/practice/session/words?session=1');
    const replace = vi.spyOn(mounted!.router, 'replace');
    navigation.exitSession('books');
    expect(replace).toHaveBeenCalledWith('/practice/books');
  });
});

describe('main navigation', () => {
  function activeTabAt(path: string): string {
    let active = '';
    const Probe = defineComponent({
      setup() {
        const tab = useMainNavActive();
        return () => {
          active = tab.value;
          return h('div');
        };
      },
    });
    mounted?.unmount();
    mounted = mountPractice(Probe, { route: { path } });
    return active;
  }

  it('marks the practice entry active inside the suite and on the vocabulary page', () => {
    expect(activeTabAt('/practice')).toBe('practice');
    expect(activeTabAt('/practice/stats')).toBe('practice');
    expect(activeTabAt('/practice/session/words')).toBe('practice');
    expect(activeTabAt('/vocabulary')).toBe('practice');
    expect(activeTabAt('/books')).not.toBe('practice');
  });
});
