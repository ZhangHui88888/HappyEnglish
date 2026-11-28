import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import routes from 'src/router/routes';

const router = createRouter({ history: createMemoryHistory(), routes });

/** Path of the innermost route record that matches `path`. */
function recordOf(path: string): string | undefined {
  return router.resolve(path).matched.at(-1)?.path;
}

describe('practice routes', () => {
  it('opens the hub for /practice with an empty view', () => {
    const resolved = router.resolve('/practice');
    expect(resolved.matched.at(-1)?.path).toContain('/practice/:view(');
    expect(resolved.params.view ?? '').toBe('');
  });

  it('selects a view for /practice/<view>', () => {
    for (const view of ['books', 'mistakes', 'vocab-test', 'stories', 'drills']) {
      const resolved = router.resolve(`/practice/${view}`);
      expect(resolved.matched.at(-1)?.path).toContain('/practice/:view(');
      expect(resolved.params.view).toBe(view);
    }
  });

  it('opens a book for /practice/books/<id>', () => {
    const resolved = router.resolve('/practice/books/12');
    expect(resolved.matched.at(-1)?.path).toBe('/practice/books/:bookId(\\d+)');
    expect(resolved.params.bookId).toBe('12');
  });

  it('opens a session for every session kind', () => {
    for (const kind of ['words', 'listening', 'typing', 'vocab-test', 'drill']) {
      const resolved = router.resolve(`/practice/session/${kind}`);
      expect(resolved.matched.at(-1)?.path).toContain('/practice/session/:kind(');
      expect(resolved.params.kind).toBe(kind);
    }
  });

  it('does not treat unknown practice paths as practice pages', () => {
    for (const path of ['/practice/unknown', '/practice/books/abc', '/practice/session/quiz']) {
      expect(recordOf(path)).toBe('/:catchAll(.*)*');
    }
  });

  it('keeps the reading vocabulary page', () => {
    expect(recordOf('/vocabulary')).toBe('/vocabulary');
  });
});
