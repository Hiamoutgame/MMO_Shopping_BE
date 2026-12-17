/**
 * Script kiểm tra hợp đồng endpoint API.
 *
 * Bản gốc nằm ở `docs/api/check_api_docs.mjs` và mặc định quét thư mục `docs/api/`:
 * kiểm tra tên file endpoint theo pattern `GET_|POST_|PATCH_|DELETE_`, đủ 10 mục bắt buộc,
 * link trong README không gãy, và đủ truy vết user story `US-USR-01..19` / `US-ADM-01..12`.
 *
 * Khi tài liệu được di chuyển sang `specs/`, các bản hợp đồng nằm trong
 * `specs/*/contracts/<module>/FILE.md` cần được kiểm tra bằng cùng bộ quy tắc này.
 * Bản copy này giữ nguyên hành vi gốc (chưa có tùy chọn CLI), chỉ bổ sung ghi chú này.
 *
 * Nguồn: `docs/api/check_api_docs.mjs` (copy ngày 05/12/2026). Bản gốc vẫn nằm trong `docs/`.
 */

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('docs/api');
const modules = [
  'identity',
  'catalog',
  'inventory',
  'shopping',
  'commerce',
  'finance',
  'integration',
  'support',
  'system',
];
const requiredSections = [
  '## Endpoint',
  '## Mô tả',
  '## Request',
  '## Validation',
  '## Response',
  '## Ràng buộc nghiệp vụ',
  '## Idempotency',
  '## Transaction & concurrency',
  '## Dữ liệu nhạy cảm',
  '## Audit',
];
const failures = [];
let endpointDocs = 0;

for (const module of modules) {
  const moduleDir = path.join(root, module);
  if (!fs.existsSync(moduleDir)) {
    failures.push(`Missing module directory: ${module}`);
    continue;
  }

  for (const file of fs.readdirSync(moduleDir).filter((name) => name.endsWith('.md'))) {
    endpointDocs += 1;
    const relativePath = `${module}/${file}`;
    const content = fs.readFileSync(path.join(moduleDir, file), 'utf8');

    if (!/^(GET|POST|PATCH|DELETE)_.+\.md$/.test(file)) {
      failures.push(`Invalid endpoint file name: ${relativePath}`);
    }

    for (const section of requiredSections) {
      if (!content.includes(section)) {
        failures.push(`Missing section ${section}: ${relativePath}`);
      }
    }

    const endpointLine = content.split('\n').find((line) => line.startsWith('- URL:')) ?? '';
    if (/\brating\b|\breview\b/i.test(`${file} ${endpointLine}`)) {
      failures.push(`V1 must not expose rating/review endpoint: ${relativePath}`);
    }
  }
}

const readmePath = path.join(root, 'README');
const readme = fs.readFileSync(readmePath, 'utf8');
const markdownLinkPattern = /\]\(([^)]+\.md)\)/g;
let match;
while ((match = markdownLinkPattern.exec(readme)) !== null) {
  const target = path.join(root, match[1]);
  if (!fs.existsSync(target)) {
    failures.push(`Broken README link: ${match[1]}`);
  }
}

// Mã tiếp sức (automation) đã gỡ ngày 2026-12-13.
const removedStories = new Set(['US-USR-16', 'US-USR-17', 'US-ADM-06']);
for (const story of [
  ...Array.from({ length: 19 }, (_, index) => `US-USR-${String(index + 1).padStart(2, '0')}`),
  ...Array.from({ length: 12 }, (_, index) => `US-ADM-${String(index + 1).padStart(2, '0')}`),
].filter((story) => !removedStories.has(story))) {
  if (!readme.includes(story)) {
    failures.push(`Missing traceability entry: ${story}`);
  }
}

console.log(JSON.stringify({ endpointDocs, failures }, null, 2));
if (failures.length > 0) {
  process.exit(1);
}
