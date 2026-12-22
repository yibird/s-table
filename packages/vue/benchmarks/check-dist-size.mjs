import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// 完整保留 Antdv Next 视觉对齐 + Surely Vue 框选交互（含排序列样式、多区间重叠底色/独立外框与拖拽自动滚动），
// 通过分组焦点环、移除重复默认声明与复用共享图标，重新守住 70KB / 10KB 严格 gzip 预算。
const budgets = [
  { file: 'dist/index.js', maxGzipBytes: 70 * 1024 },
  { file: 'dist/export.js', maxGzipBytes: 1 * 1024 },
  { file: 'dist/style.css', maxGzipBytes: 10 * 1024 },
];

const results = budgets.map(({ file, maxGzipBytes }) => {
  const content = readFileSync(resolve(packageRoot, file));
  const gzipBytes = gzipSync(content).byteLength;
  return {
    file,
    rawBytes: content.byteLength,
    gzipBytes,
    maxGzipBytes,
    status: gzipBytes <= maxGzipBytes ? 'ok' : 'failed',
  };
});

process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
if (results.some((result) => result.status === 'failed')) process.exitCode = 1;
