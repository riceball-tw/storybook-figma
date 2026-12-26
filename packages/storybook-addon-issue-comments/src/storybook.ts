import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { StoryIndex } from './tasks.ts';

/** The script behind the `storybook` command of the project. */
export function findStorybook(configDir: string): string {
  const manifest = createRequire(join(configDir, 'main.js')).resolve('storybook/package.json');
  const { bin } = JSON.parse(readFileSync(manifest, 'utf8'));
  return join(dirname(manifest), typeof bin === 'string' ? bin : bin.storybook);
}

export function readStoryIndex(configDir: string): StoryIndex {
  const directory = mkdtempSync(join(tmpdir(), 'issue-comments-'));
  try {
    const file = join(directory, 'index.json');
    const args = ['index', '--quiet', '--config-dir', configDir, '--output-file', file];
    execFileSync(process.execPath, [findStorybook(configDir), ...args], { stdio: 'ignore' });
    return JSON.parse(readFileSync(file, 'utf8'));
  } finally {
    rmSync(directory, { recursive: true });
  }
}
