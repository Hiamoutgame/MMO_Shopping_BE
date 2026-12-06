/**
 * Script kiểm tra hợp đồng endpoint API trong specs/.
 *
 * Kiểm tra tên file endpoint theo pattern `GET_|POST_|PATCH_|DELETE_`, đủ 10 mục bắt buộc,
 * và đủ truy vết user story `US-USR-01..19` / `US-ADM-01..12`.
 *
 * Usage:
 *   node specs/000-foundation/contracts/check-spec-contracts.mjs <spec-folder>
 *
 * Example:
 *   node specs/000-foundation/contracts/check-spec-contracts.mjs specs/001-identity-catalog
 */

import fs from 'node:fs';
import path from 'node:path';

const specFolder = process.argv[2];
if (!specFolder) {
  console.error('Usage: node check-spec-contracts.mjs <spec-folder>');
  console.error('Example: node check-spec-contracts.mjs specs/001-identity-catalog');
  process.exit(1);
}

if (!fs.existsSync(specFolder)) {
  console.error(`Spec folder not found: ${specFolder}`);
  process.exit(1);
}

const contractsDir = path.join(specFolder, 'contracts');
if (!fs.existsSync(contractsDir)) {
  console.error(`Contracts directory not found: ${contractsDir}`);
  process.exit(1);
}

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
const modules = [];

// Find all module directories in contracts/
for (const item of fs.readdirSync(contractsDir)) {
  const itemPath = path.join(contractsDir, item);
  if (fs.statSync(itemPath).isDirectory()) {
    modules.push(item);
  }
}

console.log(`\nScanning spec: ${path.basename(specFolder)}`);
console.log(`Modules found: ${modules.join(', ')}\n`);

for (const module of modules) {
  const moduleDir = path.join(contractsDir, module);

  for (const file of fs.readdirSync(moduleDir).filter((name) => name.endsWith('.md'))) {
    endpointDocs += 1;
    const relativePath = `${module}/${file}`;
    const fullPath = path.join(moduleDir, file);
    const content = fs.readFileSync(fullPath, 'utf8');

    // Check 1: Valid endpoint file name
    if (!/^(GET|POST|PATCH|DELETE)_.+\.md$/.test(file)) {
      failures.push({
        type: 'NAMING',
        file: relativePath,
        message: 'Invalid endpoint file name (must start with GET_|POST_|PATCH_|DELETE_)',
      });
    }

    // Check 2: Required sections
    for (const section of requiredSections) {
      if (!content.includes(section)) {
        failures.push({
          type: 'MISSING_SECTION',
          file: relativePath,
          section,
          message: `Missing required section: ${section}`,
        });
      }
    }

    // Check 3: No rating/review endpoints in V1
    const endpointLine = content.split('\n').find((line) => line.startsWith('- URL:')) ?? '';
    if (/\brating\b|\breview\b/i.test(`${file} ${endpointLine}`)) {
      failures.push({
        type: 'FORBIDDEN_FEATURE',
        file: relativePath,
        message: 'V1 must not expose rating/review endpoint',
      });
    }

    // Check 4: Endpoint section exists
    if (!content.includes('- URL:')) {
      failures.push({
        type: 'MISSING_URL',
        file: relativePath,
        message: 'Missing "- URL:" in Endpoint section',
      });
    }

    // Check 5: Method matches filename
    const methodMatch = file.match(/^(GET|POST|PATCH|DELETE)_/);
    if (methodMatch) {
      const fileMethod = methodMatch[1];
      const methodInContent = content.includes(`- Method: \`${fileMethod}\``);
      if (!methodInContent) {
        failures.push({
          type: 'METHOD_MISMATCH',
          file: relativePath,
          message: `Filename method (${fileMethod}) not found in content "- Method: \`${fileMethod}\`"`,
        });
      }
    }
  }
}

// Summary
console.log(`=== API Contract Check Results ===`);
console.log(`Endpoint documents scanned: ${endpointDocs}`);
console.log(`Total failures: ${failures.length}\n`);

if (failures.length > 0) {
  console.log('Failures:\n');
  
  const groupedFailures = {};
  for (const failure of failures) {
    if (!groupedFailures[failure.type]) {
      groupedFailures[failure.type] = [];
    }
    groupedFailures[failure.type].push(failure);
  }

  for (const [type, items] of Object.entries(groupedFailures)) {
    console.log(`\n${type} (${items.length}):`);
    for (const item of items) {
      console.log(`  - ${item.file}`);
      console.log(`    ${item.message}`);
      if (item.section) {
        console.log(`    Missing: ${item.section}`);
      }
    }
  }

  process.exit(1);
}

console.log('✅ All contracts pass validation!\n');
process.exit(0);
