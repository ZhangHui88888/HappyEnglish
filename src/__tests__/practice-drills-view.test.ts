import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { PracticeSession } from 'src/models/practice';
import PracticeDrillsView from 'src/pages/practice-page/views/PracticeDrillsView.vue';
import { ApiError } from 'src/services/api-client';
import { PracticeApi } from 'src/services/practice-api';
import { drillExample } from 'src/services/practice/drills/drill-generator';
import { makeSession } from './practice-fixtures';
import { flushPromises, mountPractice, type MountedPractice } from './practice-test-utils';

vi.mock('src/services/practice-api', () => ({
  PracticeApi: { listSessions: vi.fn(), startSession: vi.fn() },
  practiceSpeechUrl: vi.fn((text: string) => `speech:${text}`),
}));

const listSessions = vi.mocked(PracticeApi.listSessions);

const drillSession = (overrides: Partial<PracticeSession>): PracticeSession =>
  makeSession({
    kind: 'drill',
    mode: 'numbers',
    title: 'Numbers and money',
    totalItems: 20,
    completedItems: 20,
    correctItems: 17,
    wrongItems: 2,
    isCompleted: true,
    ...overrides,
  });

let mounted: MountedPractice | undefined;
let warn: MockInstance<typeof console.warn>;

async function mountView(): Promise<MountedPractice> {
  mounted = mountPractice(PracticeDrillsView, { route: { path: '/practice/drills' } });
  await flushPromises();
  return mounted;
}

const buttonByText = (host: HTMLElement, text: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll('button')].find((button) => button.textContent?.trim() === text);

function card(host: HTMLElement, name: string): HTMLElement {
  const found = [...host.querySelectorAll<HTMLElement>('.drill-type-card')].find((element) =>
    element.textContent?.includes(name),
  );
  if (!found) throw new Error(`no card "${name}"`);
  return found;
}

beforeEach(() => {
  warn = vi.spyOn(console, 'warn');
  listSessions.mockReset();
  listSessions.mockResolvedValue({ sessions: [] });
});

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  const messages = warn.mock.calls.map((call) => String(call[0]));
  warn.mockRestore();
  expect(messages.filter((message) => /intlify|Vue warn/.test(message))).toEqual([]);
});

describe('Drills view', () => {
  it('shows the four drills with what they train and an example', async () => {
    const { host } = await mountView();
    const cards = host.querySelectorAll('.drill-type-card');
    expect(cards).toHaveLength(4);
    for (const name of ['Numbers and money', 'Dates and times', 'Phone numbers and codes']) {
      expect(card(host, name).textContent).toContain('You hear');
    }
    const names = card(host, 'Spelled names');
    const example = drillExample('names', 'en-GB');
    expect(names.querySelector('q')?.textContent).toBe(example.spoken);
    expect(names.querySelector('.drill-type-card__answer')?.textContent?.trim()).toBe(
      example.answer,
    );
    expect(names.textContent).toContain('letter by letter');
  });

  it('starts a drill with the chosen number of items', async () => {
    const { host, push } = await mountView();
    const options = [...host.querySelectorAll<HTMLButtonElement>('.drill-count-picker__option')];
    expect(options.map((option) => option.textContent?.trim())).toEqual(['10', '20', '30']);
    expect(options[0]?.getAttribute('aria-pressed')).toBe('true');

    options[1]?.click();
    await flushPromises();
    expect(options[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(options[0]?.getAttribute('aria-pressed')).toBe('false');

    // Four cards, four Start buttons: each one's accessible name says which drill it starts.
    expect(
      [...host.querySelectorAll('.drill-type-card__start')].map((button) =>
        button.getAttribute('aria-label'),
      ),
    ).toEqual([
      'Start: Numbers and money',
      'Start: Dates and times',
      'Start: Phone numbers and codes',
      'Start: Spelled names',
    ]);
    buttonByText(card(host, 'Dates and times'), 'Start')?.click();
    // A round seed may follow (it lets a reload restore the round).
    expect(push).toHaveBeenCalledWith(
      expect.stringMatching(/^\/practice\/session\/drill\?type=dates&count=20(&seed=\d+)?$/),
    );
  });

  it('loads the recent drill runs and shows them', async () => {
    listSessions.mockResolvedValue({
      sessions: [
        drillSession({ id: 5 }),
        drillSession({ id: 4, mode: 'codes', totalItems: 10, correctItems: 0, wrongItems: 0 }),
      ],
    });
    const { host } = await mountView();
    expect(listSessions).toHaveBeenCalledWith({ kind: 'drill', limit: 10 });
    const rows = [...host.querySelectorAll('.drill-recent-runs__row')];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Numbers and money');
    expect(rows[0]?.textContent).toContain('17 of 20 right');
    expect(rows[0]?.querySelector('.drill-recent-runs__accuracy')?.textContent).toBe('89%');
    expect(rows[1]?.textContent).toContain('Phone numbers and codes');
    expect(rows[1]?.querySelector('.drill-recent-runs__accuracy')?.textContent).toBe('—');
  });

  it('repeats a recent drill with its type and size', async () => {
    listSessions.mockResolvedValue({
      sessions: [
        drillSession({ id: 5, mode: 'names' }),
        // A "missed items" run of 3 is repeated as a drill of the default size.
        drillSession({ id: 6, mode: 'dates', totalItems: 3, correctItems: 3, wrongItems: 0 }),
      ],
    });
    const { host, push } = await mountView();
    const rows = [...host.querySelectorAll<HTMLElement>('.drill-recent-runs__row')];
    // A round seed may follow the drill and its size (it lets a reload restore the round).
    const lastUrl = (): unknown => push.mock.calls.at(-1)?.[0];
    buttonByText(rows[0] as HTMLElement, 'Again')?.click();
    expect(lastUrl()).toMatch(/^\/practice\/session\/drill\?type=names&count=20(&seed=\d+)?$/);
    buttonByText(rows[1] as HTMLElement, 'Again')?.click();
    expect(lastUrl()).toMatch(/^\/practice\/session\/drill\?type=dates&count=10(&seed=\d+)?$/);
  });

  it('shows a run of an unknown drill without the repeat button', async () => {
    listSessions.mockResolvedValue({
      sessions: [drillSession({ id: 7, mode: 'legacy', title: 'Old drill' })],
    });
    const { host } = await mountView();
    const row = host.querySelector('.drill-recent-runs__row');
    expect(row?.textContent).toContain('Old drill');
    expect(row?.querySelector('button')).toBeNull();
  });

  it('shows loading, then the empty state', async () => {
    let resolve: (value: { sessions: PracticeSession[] }) => void = () => undefined;
    listSessions.mockReturnValue(new Promise((done) => (resolve = done)));
    const { host } = await mountView();
    expect(host.querySelector('.practice-async-state--loading')?.textContent).toContain('Loading…');
    resolve({ sessions: [] });
    await flushPromises();
    expect(host.querySelector('.practice-async-state--empty')?.textContent).toContain(
      'No drill finished yet.',
    );
  });

  it('shows a failed load as an error with retry, never as empty', async () => {
    listSessions.mockRejectedValueOnce(new ApiError('offline', 0, 'network'));
    const { host } = await mountView();
    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Retry');
    expect(host.querySelector('.practice-async-state--empty')).toBeNull();

    listSessions.mockResolvedValueOnce({ sessions: [drillSession({ id: 9 })] });
    buttonByText(alert as HTMLElement, 'Retry')?.click();
    await flushPromises();
    expect(listSessions).toHaveBeenCalledTimes(2);
    expect(host.querySelectorAll('.drill-recent-runs__row')).toHaveLength(1);
  });
});
