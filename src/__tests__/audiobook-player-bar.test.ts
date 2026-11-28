import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from 'vue';
import AudiobookPlayerBar from 'src/components/novel/AudiobookPlayerBar.vue';

let app: App | undefined;
let host: HTMLElement | undefined;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = undefined;
  host = undefined;
});

const mountBar = (readySegments = 0, preparing = false, canGenerate = true) => {
  host = document.createElement('div');
  document.body.append(host);
  const generate = vi.fn();
  const rateChange = vi.fn();
  app = createApp(AudiobookPlayerBar, {
    playing: false,
    preparing,
    progress: 0,
    readySegments,
    totalSegments: 3,
    canGenerate,
    voiceId: 'bf_emma',
    playbackRate: 1,
    continuous: true,
    onGenerate: generate,
    onRateChange: rateChange,
  });
  app.mount(host);
  return { generate, rateChange, host: host! };
};

describe('AudiobookPlayerBar 语音生成入口', () => {
  it('没有可播放片段时显示手动生成按钮并发出 generate 事件', () => {
    const { generate, host: mountedHost } = mountBar();
    const button = mountedHost.querySelector<HTMLButtonElement>('.audiobook-bar__generate');

    expect(button?.getAttribute('aria-label')).toBe('生成本章语音');
    button?.click();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('已有 ready 片段或正在生成时不重复显示手动生成按钮', () => {
    const firstMount = mountBar(1);
    expect(firstMount.host.querySelector('.audiobook-bar__generate')).toBeNull();

    app?.unmount();
    host?.remove();
    app = undefined;
    host = undefined;
    const { generate, host: mountedHost } = mountBar(0, true);
    expect(mountedHost.querySelector('.audiobook-bar__generate')).toBeNull();
    expect(generate).not.toHaveBeenCalled();
  });

  it('本章未翻译完成时隐藏手动生成按钮', () => {
    const { host: mountedHost } = mountBar(0, false, false);
    expect(mountedHost.querySelector('.audiobook-bar__generate')).toBeNull();
  });

  it('从下拉框选择播放倍率，最低支持 0.25 倍', () => {
    const { host: mountedHost, rateChange } = mountBar(1);
    const select = mountedHost.querySelector<HTMLSelectElement>('.audiobook-bar__rate select');

    expect(Array.from(select?.options ?? []).map((option) => option.value)).toEqual([
      '0.25',
      '0.5',
      '0.75',
      '1',
      '1.25',
      '1.5',
      '2',
    ]);
    if (select) {
      select.value = '0.25';
      select.dispatchEvent(new Event('change'));
    }
    expect(rateChange).toHaveBeenCalledWith(0.25);
  });
});
