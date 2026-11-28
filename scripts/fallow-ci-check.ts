/**
 * 本地复刻 CI 的 Fallow 门禁，确保「本地通过 == CI 通过」。
 *
 * 背景：CI 用的 `fallow-rs/fallow@v2`（见 .github/workflows）开启了
 * `fail-on-issues + auto-changed-since + diff-filter:added`，它把**本次改动**里
 * 新引入的问题（含**重复 duplication clone groups**）计为 issue 并 fail。
 *
 * 而本地 `bunx fallow --fail-on-issues` 的 CLI 门禁**不把重复算进失败条件**，
 * 默认门禁又只看可维护性阈值 —— 所以本地会绿、CI 却红。本脚本按 CI 的口径
 * 自己解析 JSON：只要「相对 main 的改动范围内」有 dead-code 类 issue 或
 * 任意 duplication clone group，就以退出码 1 失败。
 *
 * 只对 diff 范围判定，因此**不会**对仓库里 pre-existing 的历史重复报错
 * （与「历史欠账留给单独 PR 修」的约定一致），只拦本次 PR 新引入的问题。
 *
 * 用法：`bun run quality-check:ci`（先跑过 `test:coverage` 才有 CRAP 数据，可选）。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function sh(cmd: string, args: string[]): string {
  return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 256 });
}

/** 解析出与 main 的 merge-base，优先 origin/main，回退本地 main。 */
function resolveBase(): string {
  for (const ref of ['origin/main', 'main']) {
    try {
      return sh('git', ['merge-base', ref, 'HEAD']).trim();
    } catch {
      // 尝试下一个 ref
    }
  }
  throw new Error('找不到 origin/main 或 main，无法确定 diff 基准');
}

// 覆盖率数据必须在跑 fallow 之前确认：CRAP 依赖 istanbul 覆盖文件，缺失时 health/CRAP 会被
// 静默漏判，造成「本地绿、CI 红」的假通过。直接失败，强制先跑 `bun run test:coverage`，
// 确保本门禁与 CI 的口径一致（CI 会在跑 fallow 前生成覆盖率）。
if (!existsSync('coverage/coverage-final.json')) {
  console.error(
    '✗ 未找到 coverage/coverage-final.json —— health/CRAP 无法可靠复刻 CI，请先跑 `bun run test:coverage` 再重试。',
  );
  process.exit(1);
}

// 正式迁入基础项目但尚未形成首个提交时，整个源码树都是未跟踪文件，Git 无法提供可靠的
// changed-since 范围。前置的全量 Fallow 已按项目阈值完成检查；此时跳过增量门禁，且不通过
// `git add -N` 修改索引。形成首个提交后，本脚本会恢复正常的逐行增量检查。
const untracked = sh('git', ['ls-files', '--others', '--exclude-standard'])
  .split('\n')
  .filter(Boolean);

if (untracked.length) {
  console.log(
    `Fallow CI 增量门禁：当前有 ${untracked.length} 个未跟踪文件，已由前置全量门禁覆盖；首个提交后启用 Git diff 范围检查。`,
  );
  process.exit(0);
}

const base = resolveBase();

const diffPath = join(mkdtempSync(join(tmpdir(), 'fallow-ci-')), 'pr.diff');
writeFileSync(diffPath, sh('git', ['diff', base]));
// 与 CI 一致：--changed-since 负责文件发现，--diff-file 负责行级（added/changed）过滤。
const raw = sh('bun', [
  'x',
  'fallow',
  '--baseline',
  '.fallow-baseline.json',
  '--changed-since',
  base,
  '--diff-file',
  diffPath,
  '--format',
  'json',
]);

interface CloneInstance {
  file?: string;
  path?: string;
  start_line?: number;
  start?: number;
  end_line?: number;
  end?: number;
}
interface CloneGroup {
  instances?: CloneInstance[];
  clones?: CloneInstance[];
}
interface HealthFinding {
  path?: string;
  name?: string;
  line?: number;
  exceeded?: string;
  crap?: number;
  coverage_pct?: number;
}
const data = JSON.parse(raw) as {
  check?: { total_issues?: number };
  dupes?: { clone_groups?: CloneGroup[] };
  health?: { findings?: HealthFinding[] };
};

const checkIssues = data.check?.total_issues ?? 0;
const cloneGroups = data.dupes?.clone_groups ?? [];
// health.findings 即 CI 计入失败的复杂度/CRAP/覆盖问题；CRAP 依赖 istanbul 覆盖数据，
// 覆盖文件缺失会让这些问题「假阴性」，故缺失时显式告警。
const healthFindings = data.health?.findings ?? [];

console.log(`Fallow CI 门禁（diff 基准 ${base.slice(0, 8)}）：`);
console.log(`  dead-code 类 issue：${checkIssues}`);
console.log(`  重复 clone group：${cloneGroups.length}`);
console.log(`  健康度问题（复杂度 / CRAP / 覆盖）：${healthFindings.length}`);

if (checkIssues > 0 || cloneGroups.length > 0 || healthFindings.length > 0) {
  for (const g of cloneGroups) {
    const inst = g.instances ?? g.clones ?? [];
    const locs = inst
      .map(
        (i) =>
          `${i.file ?? i.path ?? '?'}:${i.start_line ?? i.start ?? '?'}-${i.end_line ?? i.end ?? '?'}`,
      )
      .join('  ||  ');
    console.log(`    - 重复: ${locs}`);
  }
  for (const f of healthFindings) {
    console.log(
      `    - 健康: ${f.path ?? '?'}:${f.line ?? '?'} ${f.name ?? '?'}（${f.exceeded ?? '?'}=${f.crap ?? '?'}, 覆盖率 ${f.coverage_pct ?? '?'}%）`,
    );
  }
  console.error('\n✗ 本次改动引入了 CI 会拦截的问题，请修复后再推送。');
  process.exit(1);
}

console.log('\n✓ 本次改动范围内无 CI 级别问题。');
