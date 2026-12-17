import fs from 'node:fs';
import path from 'node:path';

/**
 * Kiểm tra link Markdown nội bộ trong thư mục specs/.
 *
 * Mục đích: khi copy tài liệu từ docs/ sang specs/<domain>/, các link tương đối
 * cũ (ví dụ `../../database/entities.md`) không còn trỏ đúng nơi. Script này
 * liệt kê link gãy để sửa trước khi commit.
 *
 * Cách chạy: node scripts/check-specs-links.mjs [thư mục cần kiểm]
 */

const repositoryRoot = path.resolve(import.meta.dirname, '..');
const targetRoot = path.resolve(repositoryRoot, process.argv[2] ?? 'specs');

function collectMarkdownFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  const collected = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collected.push(...collectMarkdownFiles(entryPath));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      collected.push(entryPath);
    }
  }
  return collected;
}

function isExternalLink(linkTarget) {
  return /^(https?:|mailto:|tel:|data:|#)/i.test(linkTarget);
}

const markdownLinkPattern = /\[[^\]]*\]\(([^)]+)\)/g;
const failures = [];
let checkedFiles = 0;
let checkedLinks = 0;

for (const markdownFile of collectMarkdownFiles(targetRoot)) {
  checkedFiles += 1;
  const content = fs.readFileSync(markdownFile, 'utf8');
  const fileDirectory = path.dirname(markdownFile);
  const relativeFilePath = path.relative(repositoryRoot, markdownFile);

  let linkMatch;
  while ((linkMatch = markdownLinkPattern.exec(content)) !== null) {
    const rawTarget = linkMatch[1].trim();
    if (rawTarget.startsWith('<') && rawTarget.endsWith('>')) {
      continue;
    }

    const linkTarget = rawTarget.split('#')[0].split('?')[0];
    if (linkTarget.length === 0 || isExternalLink(linkTarget)) {
      continue;
    }

    checkedLinks += 1;
    const resolvedTarget = linkTarget.startsWith('/')
      ? path.join(repositoryRoot, linkTarget)
      : path.resolve(fileDirectory, linkTarget);

    if (!fs.existsSync(resolvedTarget)) {
      failures.push({
        file: relativeFilePath,
        link: rawTarget,
        resolved: path.relative(repositoryRoot, resolvedTarget),
      });
    }
  }
}

console.log(JSON.stringify({ checkedFiles, checkedLinks, failures }, null, 2));

if (failures.length > 0) {
  process.exit(1);
}
