import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import PracticePage from 'src/pages/PracticePage.vue';
import PracticeSessionPage from 'src/pages/PracticeSessionPage.vue';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

const variant = ref<'desktop' | 'tablet' | 'mobile'>('desktop');
vi.mock('src/composables/useDeviceVariant', () => ({
  useDeviceVariant: () => ({ variant }),
}));
vi.mock('src/services/practice-api');
// The routed views are built by other tasks; the shell only has to load the right one.
vi.mock('src/pages/practice-page/views/PracticeHubView.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    __esModule: true,
    default: defineComponent({ render: () => h('div', { class: 'stub-hub-view' }) }),
  };
});
vi.mock('src/pages/practice-session/words/WordSessionView.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    __esModule: true,
    default: defineComponent({ render: () => h('div', { class: 'stub-word-session' }) }),
  };
});
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

let mounted: MountedPractice | undefined;
afterEach(() => {
  mounted?.unmount();
  variant.value = 'desktop';
});

/** Views are async components: wait until their modules are imported and rendered. */
async function settle(): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    await vi.dynamicImportSettled();
    await flushPromises();
  }
}

describe('PracticePage', () => {
  it('shows the hub with the section navigation on desktop', async () => {
    mounted = mountPractice(PracticePage, { route: { path: '/practice' }, locale: 'zh-CN' });
    await settle();
    const text = mounted.host.textContent ?? '';
    expect(mounted.host.querySelector('.practice-desktop')).not.toBeNull();
    expect(text).toContain('学习中心');
    expect(mounted.host.querySelector('.stub-hub-view')).not.toBeNull();
    const active = mounted.host.querySelector('[aria-current="page"]');
    expect(active?.textContent).toContain('学习中心');
    expect(mounted.host.querySelector('a[href="/vocabulary"]')).not.toBeNull();
  });

  it('highlights the word books section on a book page', async () => {
    mounted = mountPractice(PracticePage, {
      route: { path: '/practice/books/3', params: { bookId: '3' } },
      locale: 'zh-CN',
    });
    await settle();
    expect(mounted.host.querySelector('[aria-current="page"]')?.textContent).toContain('词书');
  });

  it('uses the compact shell on tablets and phones', async () => {
    for (const device of ['tablet', 'mobile'] as const) {
      variant.value = device;
      mounted?.unmount();
      mounted = mountPractice(PracticePage, {
        route: { path: '/practice/stats', params: { view: 'stats' } },
      });
      await settle();
      expect(mounted.host.querySelector(`.practice-compact--${device}`)).not.toBeNull();
      expect(mounted.host.querySelector('.practice-nav--scrollable')).not.toBeNull();
      expect(mounted.host.querySelector('h1')?.textContent).toBe('Statistics');
    }
  });
});

describe('PracticeSessionPage', () => {
  it('renders the session view of the route', async () => {
    mounted = mountPractice(PracticeSessionPage, {
      route: { path: '/practice/session/words', params: { kind: 'words' } },
      locale: 'zh-CN',
    });
    await settle();
    expect(mounted.host.querySelector('.stub-word-session')).not.toBeNull();
  });

  it('sends an unknown kind back to the hub', async () => {
    mounted = mountPractice(PracticeSessionPage, {
      route: { path: '/practice/session/quiz', params: { kind: 'quiz' } },
    });
    await settle();
    expect(mounted.host.querySelector('.stub-word-session')).toBeNull();
    expect(mounted.router.currentRoute.value.path).toBe('/practice');
  });
});
