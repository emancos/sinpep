import fs from 'fs';
import path from 'path';

const MIN_PCT = Number(process.env.COVERAGE_MIN || 70);
const MAX_PCT = Number(process.env.COVERAGE_MAX || 85);

const targets = [
  { name: 'API', file: path.resolve('apps/api/coverage/coverage-summary.json') },
  { name: 'Web', file: path.resolve('apps/web/coverage/coverage-summary.json') },
];

const requested = process.argv.slice(2).map((a) => a.toLowerCase());
const activeTargets = requested.length
  ? targets.filter((t) => requested.includes(t.name.toLowerCase()))
  : targets;

let hasFailure = false;

for (const target of activeTargets) {
  if (!fs.existsSync(target.file)) {
    console.error(`[coverage-bounds] Missing coverage summary for ${target.name}: ${target.file}`);
    hasFailure = true;
    continue;
  }

  const summary = JSON.parse(fs.readFileSync(target.file, 'utf-8'));
  const total = summary.total;

  const stmts = total.statements.pct;
  const lines = total.lines.pct;
  const funcs = total.functions.pct;
  const branches = total.branches.pct;

  console.log(
    `[coverage-bounds] ${target.name}: statements=${stmts}% | lines=${lines}% | functions=${funcs}% | branches=${branches}% (target: ${MIN_PCT}%-${MAX_PCT}%)`,
  );

  for (const [metric, value] of [
    ['statements', stmts],
    ['lines', lines],
  ]) {
    if (value < MIN_PCT) {
      console.error(`[coverage-bounds] FAIL ${target.name} ${metric}=${value}% < minimum ${MIN_PCT}%`);
      hasFailure = true;
    } else if (value > MAX_PCT) {
      console.error(`[coverage-bounds] FAIL ${target.name} ${metric}=${value}% > maximum ${MAX_PCT}%`);
      hasFailure = true;
    }
  }
}

if (hasFailure) {
  process.exit(1);
}

console.log(`[coverage-bounds] OK — all checked applications are within ${MIN_PCT}%-${MAX_PCT}%.`);
