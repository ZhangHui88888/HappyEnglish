import { json, noContent, readJsonObject, requiredInt } from '../../http-helpers';
import type { PracticeRoute, PracticeRouteContext } from '../route-table';
import { parseStoryInput } from '../stories/story-input';
import {
  createStory,
  deleteStory,
  ensureStoryMaterial,
  getStory,
  listStories,
} from '../stories/story-service';

const STORIES_PATH = /^\/api\/practice\/stories$/;
const STORY_PATH = /^\/api\/practice\/stories\/(\d+)$/;
const STORY_MATERIAL_PATH = /^\/api\/practice\/stories\/(\d+)\/material$/;

function storyId({ params }: PracticeRouteContext): number {
  return requiredInt(params[0], 'id');
}

// AI 小故事：/api/practice/stories…
export const storiesRoutes: PracticeRoute[] = [
  {
    method: 'GET',
    pattern: STORIES_PATH,
    handle: async () => json({ stories: await listStories() }),
  },
  {
    method: 'POST',
    pattern: STORIES_PATH,
    handle: async ({ request }) => {
      const input = parseStoryInput(await readJsonObject(request));
      return json({ story: await createStory(input) }, 201);
    },
  },
  {
    method: 'GET',
    pattern: STORY_PATH,
    handle: async (context) => json({ story: await getStory(storyId(context)) }),
  },
  {
    method: 'POST',
    pattern: STORY_MATERIAL_PATH,
    handle: async (context) => json({ story: await ensureStoryMaterial(storyId(context)) }),
  },
  {
    method: 'DELETE',
    pattern: STORY_PATH,
    handle: async (context) => {
      await deleteStory(storyId(context));
      return noContent();
    },
  },
];
