// Build the backend image for the VPS (linux/amd64) and push it to Docker Hub.
//
//   npm run docker:push            tag = current git short SHA, plus :latest
//   npm run docker:push -- v1.2.0  custom tag, plus :latest
//
// IMAGE (e.g. youruser/mmo-shopping-be) comes from the environment or .env.
// Run `docker login` once before the first push.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import dotenv from 'dotenv';

const fileEnv = existsSync('.env') ? dotenv.parse(readFileSync('.env')) : {};
const image = process.env.IMAGE ?? fileEnv.IMAGE;
if (!image || image.startsWith('your-dockerhub-user/')) {
  console.error('Set IMAGE=<dockerhub-user>/mmo-shopping-be in .env first.');
  process.exit(1);
}

const tag =
  process.argv[2] ??
  execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();

const args = [
  'buildx', 'build',
  '--platform', 'linux/amd64',
  '-t', `${image}:${tag}`,
  '-t', `${image}:latest`,
  '--push',
  '.',
];
console.log(`docker ${args.join(' ')}`);
const result = spawnSync('docker', args, { stdio: 'inherit' });
if (result.status === 0) {
  console.log(`\nPushed ${image}:${tag} and ${image}:latest`);
}
process.exit(result.status ?? 1);
