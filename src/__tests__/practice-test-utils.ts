/**
 * Mounting helper for tests of practice UI. It gives the component what the app shell gives it
 * (Pinia, vue-i18n with the real messages, a router, PrimeVue) so a test only supplies props,
 * a route and mocks of the practice API clients.
 */
import { createApp, defineComponent, h, type Component } from 'vue';
import { createPinia, getActivePinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import {
  createMemoryHistory,
  createRouter,
  type RouteLocationNormalizedLoaded,
  type Router,
} from 'vue-router';
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import Tooltip from 'primevue/tooltip';
import { vi, type Mock } from 'vitest';
import messages from 'src/i18n';
import { PLURAL_RULES } from 'src/i18n/plural-rules';

export interface MountPracticeOptions {
  props?: Record<string, unknown>;
  /** Route the component sees from its first render on. `params` are added to the route as given. */
  route?: { path?: string; params?: Record<string, string>; query?: Record<string, string> };
  /** UI language, default 'en-US'. */
  locale?: string;
}

export interface MountedPractice {
  /** The element the component is mounted in; attached to `document.body` until `unmount()`. */
  host: HTMLElement;
  /** A plain function (safe to destructure) that does nothing when called a second time. */
  unmount: () => void;
  /** Spy on `router.push`; calls still navigate (every path matches the catch-all route). */
  push: Mock<Router['push']>;
  router: Router;
}

const realSetTimeout = globalThis.setTimeout;
const RouteStub = defineComponent({ name: 'PracticeRouteStub', render: () => h('div') });

/** jsdom has no `matchMedia`; PrimeVue overlays and reduced-motion checks call it. */
function ensureMatchMedia(): void {
  if (typeof window.matchMedia === 'function') return;
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  });
}

/** jsdom has no `ResizeObserver`; PrimeVue `Tabs` create one from a timer. */
function ensureResizeObserver(): void {
  if (typeof globalThis.ResizeObserver === 'function') return;
  class NoopResizeObserver {
    observe(): void {
      // Nothing to observe in jsdom: elements never get a layout size.
    }
    unobserve(): void {
      // See observe().
    }
    disconnect(): void {
      // See observe().
    }
  }
  globalThis.ResizeObserver = NoopResizeObserver as unknown as typeof ResizeObserver;
}

function createTestRouter(route: NonNullable<MountPracticeOptions['route']>): Router {
  const history = createMemoryHistory();
  const router = createRouter({
    history,
    routes: [{ path: '/:pathMatch(.*)*', component: RouteStub }],
  });
  const parsed = router.resolve(route.path ?? '/');
  const location = router.resolve({
    path: parsed.path,
    hash: parsed.hash,
    query: { ...parsed.query, ...route.query },
  });
  // Navigating is asynchronous. Setting the current route (and the history entry it belongs
  // to) directly lets the component read its route during the very first render.
  history.replace(location.fullPath);
  router.currentRoute.value = {
    ...location,
    params: { ...location.params, ...route.params },
  } as RouteLocationNormalizedLoaded;
  return router;
}

/**
 * Mounts `component` with Pinia (the active test instance), vue-i18n, a memory-history router
 * with a catch-all route, PrimeVue, its confirmation service and the tooltip directive.
 */
export function mountPractice(
  component: Component,
  options: MountPracticeOptions = {},
): MountedPractice {
  ensureMatchMedia();
  ensureResizeObserver();
  const router = createTestRouter(options.route ?? {});
  const push = vi.spyOn(router, 'push');
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp(component, options.props ?? {});
  app.use(getActivePinia() ?? createPinia());
  app.use(
    createI18n({
      legacy: false,
      locale: options.locale ?? 'en-US',
      messages,
      pluralRules: PLURAL_RULES,
    }),
  );
  app.use(router);
  app.use(PrimeVue, { ripple: false });
  app.use(ConfirmationService);
  app.directive('tooltip', Tooltip);
  app.mount(host);
  let mounted = true;
  return {
    host,
    push,
    router,
    unmount: () => {
      if (!mounted) return;
      mounted = false;
      app.unmount();
      host.remove();
    },
  };
}

/** Resolves after every pending promise callback has run, also while fake timers are active. */
export function flushPromises(): Promise<void> {
  return new Promise((resolve) => {
    realSetTimeout(resolve, 0);
  });
}
