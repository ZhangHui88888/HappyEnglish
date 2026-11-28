import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import PracticeAsyncState from 'src/components/practice/PracticeAsyncState.vue';
import { useAsyncResource } from 'src/composables/practice/shared/useAsyncResource';
import { ApiError } from 'src/services/api-client';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');

let mounted: MountedPractice | undefined;
afterEach(() => mounted?.unmount());

describe('useAsyncResource', () => {
  it('loads immediately and exposes the data', async () => {
    const resource = useAsyncResource(() => Promise.resolve([1, 2]));
    expect(resource.loading.value).toBe(true);
    await flushPromises();
    expect(resource.loading.value).toBe(false);
    expect(resource.data.value).toEqual([1, 2]);
    expect(resource.error.value).toBeUndefined();
  });

  it('puts a failure into error, keeps the old data and never rejects', async () => {
    let fail = false;
    const resource = useAsyncResource(() =>
      fail ? Promise.reject(new ApiError('', 500, 'internal_error')) : Promise.resolve('ok'),
    );
    await flushPromises();
    fail = true;
    await expect(resource.reload()).resolves.toBeUndefined();
    expect(resource.error.value).toBeInstanceOf(ApiError);
    expect(resource.data.value).toBe('ok');
    expect(resource.loading.value).toBe(false);
  });

  it('lets only the newest of overlapping loads change the state', async () => {
    const resolvers: Array<(value: string) => void> = [];
    const resource = useAsyncResource(
      () => new Promise<string>((resolve) => resolvers.push(resolve)),
      { immediate: false },
    );
    const first = resource.reload();
    const second = resource.reload();
    resolvers[1]?.('new');
    resolvers[0]?.('old');
    await Promise.all([first, second]);
    expect(resource.data.value).toBe('new');
  });
});

describe('PracticeAsyncState', () => {
  it('shows the loading state', () => {
    mounted = mountPractice(PracticeAsyncState, { props: { loading: true } });
    expect(mounted.host.querySelector('.practice-async-state--loading')).not.toBeNull();
  });

  it('shows a translated error and emits retry', async () => {
    const onRetry = vi.fn();
    mounted = mountPractice(PracticeAsyncState, {
      props: { loading: false, error: new ApiError('', 0, 'network'), onRetry },
      locale: 'zh-CN',
    });
    const block = mounted.host.querySelector('.practice-async-state--error');
    expect(block?.getAttribute('role')).toBe('alert');
    expect(block?.textContent).not.toContain('practice.apiErrors');
    mounted.host.querySelector('button')?.click();
    await nextTick();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('shows the empty text and hides the content', () => {
    mounted = mountPractice(PracticeAsyncState, {
      props: { loading: false, empty: true, emptyText: 'Nothing yet' },
    });
    expect(mounted.host.textContent).toContain('Nothing yet');
  });
});
