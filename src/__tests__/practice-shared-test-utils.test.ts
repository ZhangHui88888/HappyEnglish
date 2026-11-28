import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { defineComponent, h } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import InputText from 'primevue/inputtext';
import Select from 'primevue/select';
import { useConfirm } from 'primevue/useconfirm';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import {
  makeBookDetail,
  makeLearnerState,
  makePracticeWord,
  makeSession,
  makeWordSessionState,
} from './practice-fixtures';
import { flushPromises, mountPractice } from './practice-test-utils';

/** Renders what a practice view reads from the app shell. */
const Probe = defineComponent({
  props: { label: { type: String, default: '' } },
  emits: ['picked'],
  setup(props, { emit }) {
    const { t } = useI18n();
    const route = useRoute();
    const router = useRouter();
    const confirm = useConfirm();
    const store = usePracticePreferencesStore();
    return () =>
      h('section', [
        h('h1', t('workbench.home')),
        h('p', { class: 'label' }, props.label),
        h('p', { class: 'path' }, route.path),
        h('p', { class: 'kind' }, String(route.params.kind)),
        h('p', { class: 'session' }, String(route.query.session)),
        h('p', { class: 'mode' }, store.preferences.lastWordMode),
        h('p', { class: 'confirm' }, typeof confirm.require),
        h(InputText, { modelValue: 'typed' }),
        h(Select, { options: ['a', 'b'] }),
        h('button', {
          class: 'go',
          onClick: () => {
            emit('picked', 3);
            void router.push('/practice/books/3?tab=chapters');
          },
        }),
      ]);
  },
});

const text = (host: HTMLElement, selector: string): string =>
  host.querySelector(selector)?.textContent ?? '';

const hasUndefinedValue = (value: unknown): boolean => {
  if (value === undefined) return true;
  if (typeof value !== 'object' || value === null) return false;
  return Object.values(value).some(hasUndefinedValue);
};

let unmount: (() => void) | undefined;
afterEach(() => {
  unmount?.();
  unmount = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('mountPractice', () => {
  it('mounts with i18n, router, Pinia and PrimeVue without warnings', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const mounted = mountPractice(Probe);
    unmount = mounted.unmount;
    // The result satisfies the shape promised in API.md §4.
    const contract: { host: HTMLElement; unmount(): void; push: Mock } = mounted;
    expect(contract.host).toBe(mounted.host);

    expect(text(mounted.host, 'h1')).toBe('Home');
    expect(text(mounted.host, '.path')).toBe('/');
    expect(text(mounted.host, '.confirm')).toBe('function');
    expect(mounted.host.querySelector('input')?.value).toBe('typed');
    expect(mounted.host.isConnected).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('passes props, listeners and the locale', () => {
    const picked = vi.fn();
    const mounted = mountPractice(Probe, {
      props: { label: 'from props', onPicked: picked },
      locale: 'zh-CN',
    });
    unmount = mounted.unmount;

    mounted.host.querySelector<HTMLButtonElement>('.go')?.click();

    expect(text(mounted.host, 'h1')).toBe('首页');
    expect(text(mounted.host, '.label')).toBe('from props');
    expect(picked).toHaveBeenCalledWith(3);
  });

  it('shows the given route to the first render', () => {
    const mounted = mountPractice(Probe, {
      route: {
        path: '/practice/session/words',
        params: { kind: 'words' },
        query: { session: '5' },
      },
    });
    unmount = mounted.unmount;

    expect(text(mounted.host, '.path')).toBe('/practice/session/words');
    expect(text(mounted.host, '.kind')).toBe('words');
    expect(text(mounted.host, '.session')).toBe('5');
    expect(mounted.router.currentRoute.value.fullPath).toBe('/practice/session/words?session=5');
  });

  it('reads a query written into the path', () => {
    const mounted = mountPractice(Probe, {
      route: { path: '/practice/session/words?session=8&mode=x', query: { mode: 'smart' } },
    });
    unmount = mounted.unmount;

    expect(text(mounted.host, '.session')).toBe('8');
    expect(mounted.router.currentRoute.value.query).toEqual({ session: '8', mode: 'smart' });
  });

  it('spies on router.push and still navigates', async () => {
    const mounted = mountPractice(Probe, { route: { path: '/practice' } });
    unmount = mounted.unmount;

    mounted.host.querySelector<HTMLButtonElement>('.go')?.click();
    expect(mounted.push).toHaveBeenCalledTimes(1);
    expect(mounted.push).toHaveBeenCalledWith('/practice/books/3?tab=chapters');

    await flushPromises();
    expect(text(mounted.host, '.path')).toBe('/practice/books/3');

    mounted.router.back();
    await flushPromises();
    expect(text(mounted.host, '.path')).toBe('/practice');
  });

  it('uses the active Pinia of the test', () => {
    usePracticePreferencesStore().setLastWordMode('recall');

    const mounted = mountPractice(Probe);
    unmount = mounted.unmount;

    expect(text(mounted.host, '.mode')).toBe('recall');
  });

  it('detaches the host on unmount and tolerates a second call', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host, unmount: unmountProbe } = mountPractice(Probe);

    unmountProbe();
    unmountProbe();

    expect(host.isConnected).toBe(false);
    expect(host.innerHTML).toBe('');
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('flushPromises', () => {
  it('waits for chained promise callbacks', async () => {
    const steps: number[] = [];
    void Promise.resolve()
      .then(() => steps.push(1))
      .then(() => Promise.resolve())
      .then(() => steps.push(2));

    await flushPromises();

    expect(steps).toEqual([1, 2]);
  });

  it('also resolves while fake timers are installed', async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    void Promise.resolve().then(done);

    await flushPromises();

    expect(done).toHaveBeenCalledTimes(1);
  });
});

describe('practice fixtures', () => {
  it('builds a complete default word without undefined fields', () => {
    const word = makePracticeWord();

    expect(word).toMatchObject({
      wordKey: 'apple',
      headword: 'apple',
      partsOfSpeech: ['n'],
      definition: 'n. 苹果',
      senses: [{ pos: 'n.', text: '苹果' }],
      shortDefinition: { pos: 'n.', text: '苹果' },
      state: { wordKey: 'apple', isMastered: false },
    });
    expect(word.example?.en).toContain(word.example?.match);
    expect(word.options).toHaveLength(4);
    expect(word.options?.filter((option) => option.wordKey === 'apple')).toEqual([
      { wordKey: 'apple', pos: 'n.', text: '苹果' },
    ]);
    expect(hasUndefinedValue(word)).toBe(false);
  });

  it('lets overrides replace fields and follows a new headword', () => {
    const sample = makePracticeWord({ headword: 'River' });
    expect(sample.wordKey).toBe('river');
    expect(sample.state.wordKey).toBe('river');

    const custom = makePracticeWord({ headword: 'give up', definition: 'v. 放弃' });
    expect(custom).toMatchObject({
      wordKey: 'give up',
      headword: 'give up',
      definition: 'v. 放弃',
    });
    expect(custom.example?.match).toBe('give up');
    expect(custom.options?.some((option) => option.wordKey === 'give up')).toBe(true);

    const keyed = makePracticeWord({ wordKey: 'custom key', state: makeLearnerState() });
    expect(keyed.wordKey).toBe('custom key');
    expect(keyed.state.wordKey).toBe('apple');
  });

  it('removes an optional field with delete', () => {
    const word = makePracticeWord();
    delete word.options;
    delete word.example;

    expect('options' in word).toBe(false);
    expect(hasUndefinedValue(word)).toBe(false);
  });

  it('builds learner states', () => {
    expect(makeLearnerState()).toEqual({
      wordKey: 'apple',
      isFavorite: false,
      isMastered: false,
      inErrorBook: false,
      inReview: false,
      correctCount: 0,
      wrongCount: 0,
      streak: 0,
    });
    expect(makeLearnerState({ inReview: true, reviewDueDate: '2026-12-01' })).toMatchObject({
      inReview: true,
      reviewDueDate: '2026-12-01',
    });
  });

  it('builds sessions that match their kind', () => {
    const chapter = makeSession();
    expect(chapter).toMatchObject({
      kind: 'chapter',
      mode: 'dictation',
      book: { id: 1, builtinKey: 'ielts' },
      chapter: { id: 101, position: 1 },
      chapterPosition: 1,
      isCompleted: false,
    });
    expect(chapter.localDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const review = makeSession({ kind: 'review', id: 9, isCompleted: true });
    expect(review).toMatchObject({ kind: 'review', id: 9, isCompleted: true });
    expect('book' in review).toBe(false);
    expect('chapter' in review).toBe(false);
    expect(hasUndefinedValue(chapter) || hasUndefinedValue(review)).toBe(false);
  });

  it('builds a word session with distinct, answerable words', () => {
    const state = makeWordSessionState(5);

    expect(state.session.totalItems).toBe(5);
    expect(state.answered).toEqual([]);
    expect(new Set(state.words.map((word) => word.wordKey)).size).toBe(5);
    for (const word of state.words) {
      const keys = word.options?.map((option) => option.wordKey) ?? [];
      expect(keys).toHaveLength(4);
      expect(new Set(keys).size).toBe(4);
      expect(keys).toContain(word.wordKey);
      expect(new Set(word.options?.map((option) => option.text)).size).toBe(4);
      expect(word.state.wordKey).toBe(word.wordKey);
    }
    expect(
      new Set(state.words.map((word) => word.options?.[0]?.wordKey === word.wordKey)).size,
    ).toBe(2);
    expect(hasUndefinedValue(state)).toBe(false);
  });

  it('builds small, large and overridden word sessions', () => {
    expect(makeWordSessionState().words).toHaveLength(3);
    expect(makeWordSessionState(1).words[0]?.options).toHaveLength(4);

    const large = makeWordSessionState(20);
    expect(new Set(large.words.map((word) => word.wordKey)).size).toBe(20);
    expect(large.words[19]?.headword).toBe('word20');

    const session = makeSession({ kind: 'errors', mode: 'recall' });
    const overridden = makeWordSessionState(2, { session, skippedMastered: 4 });
    expect(overridden.session).toBe(session);
    expect(overridden.skippedMastered).toBe(4);
  });

  it('builds a book with numbered chapters', () => {
    const book = makeBookDetail();
    expect(book.chapters.map((chapter) => chapter.position)).toEqual([1, 2, 3]);
    expect(book).toMatchObject({
      chapterCount: 3,
      wordCount: 150,
      kind: 'builtin',
      inLibrary: true,
    });
    expect(book.chapters.every((chapter) => !('title' in chapter))).toBe(true);
    expect(hasUndefinedValue(book)).toBe(false);

    const custom = makeBookDetail(1, { kind: 'custom', title: 'Mine', wordOrder: 'original' });
    expect(custom).toMatchObject({ kind: 'custom', title: 'Mine', chapterCount: 1 });
    expect(custom.chapters).toHaveLength(1);
  });
});
