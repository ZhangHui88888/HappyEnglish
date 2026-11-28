/** Entry point of the drill generators (SPEC 6.13): pure, seeded through `DrillOptions.random`. */
import type { DictionaryAccent } from 'src/models/learning';
import { codeDrillItem, phoneItem } from './codes-drill';
import { calendarDateItem, dateDrillItem } from './dates-drill';
import { normalizeDrillAnswer } from './drill-answer';
import { createSeededRandom } from './drill-random';
import type { DrillItem, DrillItemFactory, DrillOptions, DrillType } from './drill-types';
import { nameDrillItem, surnameItem } from './names-drill';
import { numberDrillItem, priceItem } from './numbers-drill';

const GENERATORS: Readonly<Record<DrillType, DrillItemFactory>> = {
  numbers: numberDrillItem,
  dates: dateDrillItem,
  codes: codeDrillItem,
  names: nameDrillItem,
};
/** The kind of item each drill shows as its example. */
const EXAMPLES: Readonly<Record<DrillType, DrillItemFactory>> = {
  numbers: priceItem,
  dates: calendarDateItem,
  codes: phoneItem,
  names: surnameItem,
};
/** Gives typical examples: "£38.50", "Harrington" (double R), a phone number with "double". */
const EXAMPLE_SEED = 91;
/** Attempts per item to find an answer the run does not have yet. */
const TRIES_PER_ITEM = 25;

/** `count` items of one drill; no answer repeats while the generator can avoid it. */
export function generateDrillItems(
  type: DrillType,
  count: number,
  options: DrillOptions,
): DrillItem[] {
  const generate = GENERATORS[type];
  const items: DrillItem[] = [];
  const answers = new Set<string>();
  for (let tries = 0; items.length < count && tries < count * TRIES_PER_ITEM; tries += 1) {
    const item = generate(options);
    const key = normalizeDrillAnswer(item.answer);
    if (answers.has(key)) continue;
    answers.add(key);
    items.push(item);
  }
  while (items.length < count) items.push(generate(options));
  return items;
}

/** The same sample item of a drill every time, for its description. */
export function drillExample(type: DrillType, accent: DictionaryAccent): DrillItem {
  return EXAMPLES[type]({ random: createSeededRandom(EXAMPLE_SEED), accent });
}
