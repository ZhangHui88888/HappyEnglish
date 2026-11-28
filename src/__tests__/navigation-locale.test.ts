import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, type App, type PropType } from 'vue';
import { createI18n } from 'vue-i18n';
import AppSideMenu from 'src/components/layout/AppSideMenu.vue';
import messages from 'src/i18n';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('src/stores/books', () => ({ useBooksStore: () => ({ books: [] }) }));
vi.mock('src/composables/useMainNavActive', () => ({ useMainNavActive: () => 'home' }));

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.replaceChildren();
});

describe('导航切换语言', () => {
  it('无需重建组件即可更新导航和收藏空状态', async () => {
    const i18n = createI18n({ legacy: false, locale: 'en-US', messages });
    const container = document.createElement('div');
    document.body.append(container);
    app = createApp({ render: () => h(AppSideMenu) });
    app.component(
      // Match PrimeVue's auto-registered component name in the production template.
      // eslint-disable-next-line vue/multi-word-component-names, vue/no-reserved-component-names
      'Menu',
      defineComponent({
        props: { model: { type: Array as PropType<{ label: string }[]>, required: true } },
        setup: (props) => () =>
          h(
            'div',
            props.model.map((item) => h('span', item.label)),
          ),
      }),
    );
    app.use(i18n).mount(container);
    expect(container.textContent).toContain('Home');
    expect(container.textContent).toContain('No favorite books yet');
    i18n.global.locale.value = 'de-DE';
    await nextTick();
    expect(container.textContent).toContain('Startseite');
    expect(container.textContent).toContain('Noch keine Lieblingsbücher');
    expect(container.textContent).not.toContain('Home');
    i18n.global.locale.value = 'zh-CN';
    await nextTick();
    expect(container.textContent).toContain('首页');
  });
});
