import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useReaderFullscreen } from 'src/composables/book-details/useReaderFullscreen';

describe('全屏阅读', () => {
  let scope: ReturnType<typeof effectScope>;
  let reader: ReturnType<typeof useReaderFullscreen>;
  let fullscreenElement: Element | null;
  const requestFullscreen = vi.fn();
  const exitFullscreen = vi.fn();

  beforeEach(() => {
    fullscreenElement = null;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    });
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreen,
    });
    requestFullscreen.mockReset().mockImplementation(() => {
      fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    exitFullscreen.mockReset().mockImplementation(() => {
      fullscreenElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    scope = effectScope();
    scope.run(() => {
      reader = useReaderFullscreen();
    });
  });

  afterEach(() => scope.stop());

  it('进入全屏并在退出时恢复普通布局', async () => {
    await reader.toggle();
    expect(reader.isActive.value).toBe(true);
    expect(document.documentElement.hasAttribute('data-reader-fullscreen')).toBe(true);
    expect(requestFullscreen).toHaveBeenCalledOnce();
    await reader.toggle();
    expect(reader.isActive.value).toBe(false);
    expect(document.documentElement.hasAttribute('data-reader-fullscreen')).toBe(false);
    expect(exitFullscreen).toHaveBeenCalledOnce();
  });

  it('浏览器拒绝全屏时仍可沉浸阅读并用 Escape 退出', async () => {
    requestFullscreen.mockRejectedValue(new Error('denied'));
    await reader.toggle();
    expect(reader.isActive.value).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(reader.isActive.value).toBe(false);
    expect(exitFullscreen).not.toHaveBeenCalled();
  });

  it('浏览器原生退出全屏后同步恢复侧栏', async () => {
    await reader.toggle();
    fullscreenElement = null;
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(reader.isActive.value).toBe(false);
    expect(document.documentElement.hasAttribute('data-reader-fullscreen')).toBe(false);
  });

  it('离开阅读页面时释放全屏和事件监听', async () => {
    await reader.toggle();
    scope.stop();
    expect(reader.isActive.value).toBe(false);
    expect(exitFullscreen).toHaveBeenCalledOnce();
    expect(document.documentElement.hasAttribute('data-reader-fullscreen')).toBe(false);
  });

  it('不会退出进入阅读前已有的浏览器全屏', async () => {
    fullscreenElement = document.documentElement;
    await reader.toggle();
    await reader.toggle();
    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(exitFullscreen).not.toHaveBeenCalled();
  });

  it('请求未完成就离开页面时不会遗留浏览器全屏', async () => {
    let complete!: () => void;
    requestFullscreen.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          complete = () => {
            fullscreenElement = document.documentElement;
            resolve();
          };
        }),
    );
    const entering = reader.toggle();
    scope.stop();
    complete();
    await entering;
    expect(reader.isActive.value).toBe(false);
    expect(fullscreenElement).toBeNull();
  });
});
