/**
 * Loading of a listening run: one material, or the sentence mistake book across materials
 * (newest first, one page of the largest size). The mistake book carries no names, so the
 * names of each material are fetched once, when the run first reaches one of its sentences.
 */
import { shallowRef, type ShallowRef } from 'vue';
import { PRACTICE_LIMITS } from 'src/constants/practice';
import { PracticeListeningApi } from 'src/services/practice-listening-api';
import type { ListeningSessionConfig, ListeningSessionData } from './listening-types';

export async function loadSessionData(
  config: ListeningSessionConfig,
): Promise<ListeningSessionData> {
  if (config.materialId === undefined) {
    const page = await PracticeListeningApi.listSentenceErrors({
      page: 1,
      pageSize: PRACTICE_LIMITS.pageSize.max,
    });
    return { title: '', sentences: page.items, names: [] };
  }
  const { material } = await PracticeListeningApi.getMaterial(config.materialId);
  return { title: material.title, sentences: material.sentences, names: material.names };
}

interface MaterialNamesCache {
  /** Names per material id; a material whose names could not be loaded maps to `[]`. */
  names: ShallowRef<ReadonlyMap<number, readonly string[]>>;
  /** Loads the names of a material once; failures only mean "no hints". */
  ensure: (materialId: number) => void;
}

export function createMaterialNamesCache(): MaterialNamesCache {
  const names = shallowRef<ReadonlyMap<number, readonly string[]>>(new Map());
  const requested = new Set<number>();

  const store = (materialId: number, list: readonly string[]): void => {
    names.value = new Map(names.value).set(materialId, list);
  };

  function ensure(materialId: number): void {
    if (requested.has(materialId)) return;
    requested.add(materialId);
    PracticeListeningApi.getMaterial(materialId)
      .then(({ material }) => store(materialId, material.names))
      .catch(() => store(materialId, []));
  }

  return { names, ensure };
}
