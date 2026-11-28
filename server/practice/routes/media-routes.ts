import { PRACTICE_LIMITS } from '../../../src/constants/practice';
import type { DictionaryAccent } from '../../../src/models/learning';
import { audioFileResponse } from '../../audio-storage';
import { HttpError, json, readJsonObject, requiredInt, stringArray } from '../../http-helpers';
import { harvestExamples } from '../media/example-harvest';
import { parseExampleInputs } from '../media/example-input';
import { listMissingExampleKeys, saveExamples } from '../media/example-store';
import { getSpeechAudioPath } from '../media/speech-service';
import type { PracticeRoute } from '../route-table';

// 例句与语音：/api/practice/examples…、/api/practice/speech

function accentParam(value: string | null): DictionaryAccent {
  if (value === 'en-GB' || value === 'en-US') return value;
  throw new HttpError(400, 'validation_failed', 'accent 必须是 en-GB 或 en-US');
}

export const mediaRoutes: PracticeRoute[] = [
  {
    method: 'POST',
    pattern: /^\/api\/practice\/examples\/harvest$/,
    async handle({ request }) {
      const body = await readJsonObject(request);
      const wordKeys = stringArray(body.wordKeys, 'wordKeys', PRACTICE_LIMITS.harvestWordKeys);
      return json({ examples: await harvestExamples(wordKeys) });
    },
  },
  {
    method: 'PUT',
    pattern: /^\/api\/practice\/examples$/,
    async handle({ request }) {
      const body = await readJsonObject(request);
      return json(await saveExamples(parseExampleInputs(body.examples)));
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/practice\/examples\/missing$/,
    async handle({ url }) {
      const chapterId = requiredInt(url.searchParams.get('chapterId'), 'chapterId');
      return json({ wordKeys: await listMissingExampleKeys(chapterId) });
    },
  },
  {
    method: 'GET',
    pattern: /^\/api\/practice\/speech$/,
    async handle({ request, url }) {
      // `v` only versions the URL for the browser cache; the server ignores it.
      const accent = accentParam(url.searchParams.get('accent'));
      const path = await getSpeechAudioPath(url.searchParams.get('text') ?? '', accent);
      return await audioFileResponse(request, path);
    },
  },
];
