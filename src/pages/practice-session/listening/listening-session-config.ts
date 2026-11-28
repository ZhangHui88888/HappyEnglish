/**
 * The listening session URL (SPEC §7): `?material=<id>&mode=marking|dictation|playback
 * [&from=<ordinal>][&scope=all|review]`, or `?scope=errors&mode=dictation` for the sentence
 * mistakes of every material.
 */
import type { LocationQuery } from 'vue-router';
import type { ListeningMode } from 'src/models/practice-listening';
import type { ListeningSessionConfig } from './listening-types';

export const LISTENING_MODES: readonly ListeningMode[] = ['marking', 'dictation', 'playback'];

const POSITIVE_INT = /^[1-9]\d{0,8}$/;

/** The first value of a query parameter, `undefined` when it is missing. */
function single(value: LocationQuery[string] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first : undefined;
}

function positiveInt(value: string | undefined): number | undefined {
  return value !== undefined && POSITIVE_INT.test(value) ? Number(value) : undefined;
}

function materialConfig(
  mode: ListeningMode,
  scope: string,
  query: LocationQuery,
): ListeningSessionConfig | undefined {
  if (scope !== 'all' && scope !== 'review') return undefined;
  const materialId = positiveInt(single(query.material));
  if (materialId === undefined) return undefined;
  const from = positiveInt(single(query.from));
  return { mode, scope, materialId, ...(from === undefined ? {} : { from }) };
}

/** The session the query asks for, or `undefined` when the link is incomplete or invalid. */
export function parseListeningQuery(query: LocationQuery): ListeningSessionConfig | undefined {
  const mode = LISTENING_MODES.find((candidate) => candidate === single(query.mode));
  if (!mode) return undefined;
  const scope = single(query.scope) ?? 'all';
  if (scope === 'errors') return mode === 'dictation' ? { mode, scope } : undefined;
  return materialConfig(mode, scope, query);
}

/** Run registry key: `listening:<material id | errors>:<mode>`. */
export function listeningRunKey(config: ListeningSessionConfig): string {
  return `listening:${config.materialId ?? 'errors'}:${config.mode}`;
}

/** Whether a run created for `a` serves a view opened for `b`. */
export function sameListeningConfig(a: ListeningSessionConfig, b: ListeningSessionConfig): boolean {
  return (
    a.mode === b.mode && a.scope === b.scope && a.materialId === b.materialId && a.from === b.from
  );
}
