import { describe, expect, it } from 'bun:test';
import { createApp } from 'vue';
import ChapterContentUnavailableState from 'src/components/novel/ChapterContentUnavailableState.vue';

describe('ChapterContentUnavailableState', () => {
  it('明确提示接口不可用，并提供作者邮箱入口', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const app = createApp(ChapterContentUnavailableState);

    app.mount(host);

    expect(host.textContent).toContain('接口不可用');
    expect(host.textContent).toContain('请将错误截图邮件发给作者');
    expect(host.querySelector('a')?.getAttribute('href')).toContain(
      'mailto:harry.zhang592802@gmail.com',
    );

    app.unmount();
    host.remove();
  });
});
