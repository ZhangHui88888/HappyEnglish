import { afterEach, describe, expect, it } from 'vitest';
import { findAudiobookScrollTarget } from 'src/utils/audiobook-scroll';

describe('findAudiobookScrollTarget', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('优先定位预览模式的当前句', () => {
    document.body.innerHTML = `
      <div id="reader">
        <div id="paragraph-p1">
          <span class="reading-sentence--spoken">当前播放句</span>
        </div>
      </div>
    `;

    const target = findAudiobookScrollTarget(document.querySelector('#reader')!, 'p1');

    expect(target?.textContent).toBe('当前播放句');
    expect(target?.classList.contains('reading-sentence--spoken')).toBe(true);
  });

  it('兼容编辑模式的当前句高亮', () => {
    document.body.innerHTML = `
      <div id="reader">
        <div id="paragraph-p2">
          <span class="learning-sentence-active">当前播放句</span>
        </div>
      </div>
    `;

    const target = findAudiobookScrollTarget(document.querySelector('#reader')!, 'p2');

    expect(target?.classList.contains('learning-sentence-active')).toBe(true);
  });

  it('当前句高亮尚未挂载时回退到段落节点', () => {
    document.body.innerHTML = '<div id="reader"><div id="paragraph-p3">段落</div></div>';
    const paragraph = document.querySelector<HTMLElement>('#paragraph-p3');

    expect(findAudiobookScrollTarget(document.querySelector('#reader')!, 'p3')).toBe(paragraph);
  });

  it('目标段落未渲染时返回 null', () => {
    document.body.innerHTML = '<div id="reader"></div>';

    expect(findAudiobookScrollTarget(document.querySelector('#reader')!, 'missing')).toBeNull();
  });
});
