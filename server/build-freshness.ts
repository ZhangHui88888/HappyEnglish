import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const SKIPPED_DIRECTORIES = new Set(['node_modules', '__tests__']);

async function modifiedAt(file: string): Promise<number | undefined> {
  try {
    return (await stat(file)).mtimeMs;
  } catch {
    return undefined;
  }
}

/** 目录或文件里是否有比 `since` 更新的构建输入；测试文件不进产物，不算。 */
async function hasNewerInput(target: string, since: number): Promise<boolean> {
  let entries;
  try {
    entries = await readdir(target, { withFileTypes: true });
  } catch {
    // 不是目录（或不存在）：按单个文件比较。
    const modified = await modifiedAt(target);
    return modified !== undefined && modified > since;
  }
  for (const entry of entries) {
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) {
      if (SKIPPED_DIRECTORIES.has(entry.name)) continue;
      if (await hasNewerInput(full, since)) return true;
    } else if (!entry.name.endsWith('.test.ts')) {
      const modified = await modifiedAt(full);
      if (modified !== undefined && modified > since) return true;
    }
  }
  return false;
}

/**
 * 前端产物是否需要重新构建：产物不存在，或任一输入（文件或目录，递归）比产物新。
 */
export async function isBuildStale(options: {
  output: string;
  inputs: string[];
}): Promise<boolean> {
  const builtAt = await modifiedAt(options.output);
  if (builtAt === undefined) return true;
  for (const input of options.inputs) {
    if (await hasNewerInput(input, builtAt)) return true;
  }
  return false;
}
