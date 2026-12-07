import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Phase 4 视觉与样式精修后（完整保留 ui/* 内部复用组件、AntD wave、ui/popup 与升级双主题 Token）：
// 主入口 gzip ≈ 68.5KB、样式 gzip ≈ 9.6KB，显著低于 Phase 1 (76KB) 与 Phase 2 (82.1KB) 基线。
// 导出工具已拆到 ./export 子路径，主包只保留运行时必需的实现。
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
