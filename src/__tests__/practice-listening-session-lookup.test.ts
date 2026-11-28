import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import PracticeLookupText from 'src/components/practice/PracticeLookupText.vue';
import { LearningApi } from 'src/services/learning-api';
import { practiceSpeechUrl } from 'src/services/practice-api';
import { usePracticePreferencesStore } from 'src/stores/practice-preferences';
import { useReaderStore } from 'src/stores/reader';
import { SAMPLE_ENTRY, resetSpeech, speech, wordCard } from './practice-listening-session-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api');
vi.mock('src/services/practice-listening-api');
vi.mock('src/services/practice-plan-api');
vi.mock('src/services/learning-api');
vi.mock('src/composables/practice/sessions/useSpeechPlayer', async () => ({
  useSpeechPlayer: (await import('./practice-listening-session-fixtures')).fakeUseSpeechPlayer,
}));
vi.mock('src/components/novel/WordCardPopover.vue', async () => ({
  default: (await import('./practice-listening-session-fixtures')).WordCardStub,
}));

const TEXT = 'Jiang Chen’s door opened at 7:30, well-known and quiet.';
let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

function mountText(props: Record<string, unknown> = {}): HTMLElement {
  mounted = mountPractice(PracticeLookupText, { props: { text: TEXT, ...props } });
  return mounted.host;
}

function word(host: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(
    host.querySelectorAll<HTMLButtonElement>('.practice-lookup-text__word'),
  ).find((candidate) => candidate.textContent?.trim() === text);
  if (!button) throw new Error(`No word "${text}"`);
  return button;
}

const cardText = (host: HTMLElement, part: string): string =>
  host.querySelector(`.word-card-stub__${part}`)?.textContent ?? '';

beforeEach(() => {
  resetSpeech();
  wordCard.open.mockClear();
  warn = vi.spyOn(console, 'warn');
  vi.mocked(practiceSpeechUrl).mockImplementation((text, accent) => `/speech/${accent}/${text}`);
  vi.mocked(LearningApi.lookupDictionary).mockResolvedValue(SAMPLE_ENTRY);
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('PracticeLookupText', () => {
  it('turns every word into a button and keeps the text between the words', () => {
    const host = mountText();
    const words = Array.from(host.querySelectorAll('.practice-lookup-text__word'));

    expect(words.map((button) => button.textContent?.trim())).toEqual([
      'Jiang',
      'Chen’s',
      'door',
      'opened',
      'at',
      'well-known',
      'and',
      'quiet',
    ]);
    const shown = host.querySelector('.practice-lookup-text')?.textContent?.replace(/\s+/g, ' ');
    expect(shown?.startsWith('Jiang Chen’s door opened at 7:30, well-known and quiet.')).toBe(true);
  });

  it('looks a clicked word up, opens the card and reads the word aloud', async () => {
    const onLookup = vi.fn();
    const host = mountText({ onLookup });

    word(host, 'opened').click();
    expect(wordCard.open).toHaveBeenCalledWith(expect.any(MouseEvent));
    expect(onLookup).toHaveBeenCalledWith('opened');
    expect(speech.plays.map((play) => play.url)).toEqual(['/speech/en-GB/opened']);
    await flushPromises();

    expect(LearningApi.lookupDictionary).toHaveBeenCalledWith('opened');
    expect(cardText(host, 'word')).toBe('opened');
    expect(cardText(host, 'entry')).toBe('open');
    expect(cardText(host, 'state')).toBe('');
    expect(
      warn.mock.calls
        .flat()
        .map(String)
        .filter((line) => line.includes('[intlify]')),
    ).toEqual([]);
  });

  it('straightens a curly apostrophe and follows the reader accent', async () => {
    useReaderStore().wordPronunciation = 'en-US';
    const host = mountText();

    word(host, 'Chen’s').click();
    await flushPromises();

    expect(LearningApi.lookupDictionary).toHaveBeenCalledWith("Chen's");
    expect(speech.plays[0]?.url).toBe("/speech/en-US/Chen's");
  });

  it('stays silent when auto-play on lookup is off, but plays from the card', async () => {
    usePracticePreferencesStore().update('sound', { autoPlayOnLookup: false });
    const host = mountText();

    word(host, 'quiet').click();
    await flushPromises();
    expect(speech.plays).toEqual([]);

    host.querySelector<HTMLButtonElement>('.word-card-stub__play')?.click();
    expect(speech.plays.map((play) => play.url)).toEqual(['/speech/en-US/quiet']);
  });

  it('shows a failed lookup in the card and keeps only the newest lookup', async () => {
    let resolveFirst: (entry: typeof SAMPLE_ENTRY) => void = () => undefined;
    vi.mocked(LearningApi.lookupDictionary)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
      )
      .mockRejectedValueOnce(new Error('学习服务请求失败（500）'));
    const host = mountText();

    word(host, 'door').click();
    word(host, 'quiet').click();
    await flushPromises();
    resolveFirst(SAMPLE_ENTRY);
    await flushPromises();

    expect(cardText(host, 'word')).toBe('quiet');
    expect(cardText(host, 'entry')).toBe('');
    expect(cardText(host, 'state')).toBe('Something went wrong. Try again.');
  });
});
