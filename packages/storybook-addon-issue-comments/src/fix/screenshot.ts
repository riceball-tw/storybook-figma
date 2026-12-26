import { execFile, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { findStorybook } from '../storybook.ts';
import type { Task } from '../tasks.ts';
import { projectEnvironment } from './environment.ts';

const run = promisify(execFile);

const START_TIMEOUT = 90_000;
const TOOLBAR_HEIGHT = 40;

const clamp = (value: number, min: number, max: number) => Math.round(Math.min(Math.max(value, min), max));

/**
 * Saves how the pinned story looks right now. Returns null if that does not work, as comments can
 * be fixed without.
 */
export async function takeScreenshot(task: Task, configDir: string, file: string) {
  const env = projectEnvironment();
  try {
    await run('playwright', ['--version'], { env });
  } catch {
    console.log('No screenshots, because the command "playwright" is missing.');
    return null;
  }

  const port = await findFreePort();
  const args = ['dev', '--ci', '--quiet', '--port', String(port), '--exact-port', '--config-dir', configDir];
  const storybook = spawn(process.execPath, [findStorybook(configDir), ...args], {
    env: { ...env, STORYBOOK_DISABLE_TELEMETRY: '1' },
    stdio: 'ignore',
  });
  try {
    const origin = `http://localhost:${port}`;
    await waitFor(`${origin}/index.json`, () => storybook.exitCode === null);
    // The size of the canvas when the comment was made, in case the story is responsive.
    const [width, height] = task.pin.viewport;
    const size = [clamp(width, 320, 2560), clamp(height, 300, 2000) + TOOLBAR_HEIGHT];
    const url = `${origin}/${task.path}&nav=false&panel=false`;
    const options = ['--viewport-size', size.join(), '--wait-for-timeout', '4000'];
    await run('playwright', ['screenshot', ...options, url, file], { env, timeout: 60_000 });
    return file;
  } catch (error) {
    console.log(`No screenshot: ${error instanceof Error ? error.message : error}`);
    return null;
  } finally {
    storybook.kill();
  }
}

async function waitFor(url: string, isRunning: () => boolean) {
  const end = Date.now() + START_TIMEOUT;
  while (isRunning() && Date.now() < end) {
    const isReady = await fetch(url).then(
      (response) => response.ok,
      () => false,
    );
    if (isReady) return;
    await wait(300);
  }
  throw new Error('Storybook did not start');
}

async function findFreePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}
