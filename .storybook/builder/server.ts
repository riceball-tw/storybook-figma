import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Channel } from 'storybook/internal/channels';
import { isValidName } from './code.ts';
import { SAVE_REQUEST, SAVE_RESPONSE, type SaveRequest, type SaveResponse } from './saveEvents.ts';

/** Lets the builder save story files, in this directory only. Runs in the dev server. */
export const saveDemosTo = (directory: string) => (channel: Channel) => {
  channel.on(SAVE_REQUEST, async ({ id, name, code, overwrite }: SaveRequest) => {
    const respond = (error: string | null) =>
      channel.emit(SAVE_RESPONSE, { id, error } satisfies SaveResponse);

    if (!isValidName(name)) return respond('the name is not valid');
    try {
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, `${name}.stories.tsx`), code, {
        flag: overwrite ? 'w' : 'wx',
      });
      respond(null);
    } catch (error) {
      const exists = (error as NodeJS.ErrnoException).code === 'EEXIST';
      respond(
        exists ? 'a demo with this name exists. Open it first, or pick another name' : String(error),
      );
    }
  });
  return channel;
};
