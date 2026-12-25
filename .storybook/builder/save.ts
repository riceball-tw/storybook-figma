import { addons } from 'storybook/preview-api';
import { type IssueTracker, repositoryUrl } from '../pins/issue';
import { SAVE_REQUEST, SAVE_RESPONSE, type SaveRequest, type SaveResponse } from './saveEvents';
import { createId } from './tree';

const TIMEOUT = 5000;

/** GitHub's login redirect fails above about 4 KB. */
const MAX_URL_LENGTH = 4000;

const RECENT_KEY = 'demo-builder:recent-save';
const RECENT = 10_000;

/**
 * A new file makes Storybook reload the builder, even more than once and often before the dev
 * server's answer arrives. This tells the reloaded builder what happened.
 */
export function findRecentSave(): string | null {
  const [file, time] = (sessionStorage.getItem(RECENT_KEY) ?? '').split('|');
  return file && Date.now() - Number(time) < RECENT ? file : null;
}

export function saveDemo(file: string, request: Omit<SaveRequest, 'id'>): Promise<void> {
  sessionStorage.setItem(RECENT_KEY, `${file}|${Date.now()}`);
  const channel = addons.getChannel();
  const id = createId();
  return new Promise((resolve, reject) => {
    const finish = (error: string | null) => {
      clearTimeout(timer);
      channel.off(SAVE_RESPONSE, onResponse);
      if (error) {
        sessionStorage.removeItem(RECENT_KEY);
        reject(new Error(error));
      } else {
        resolve();
      }
    };
    const onResponse = (response: SaveResponse) => {
      if (response.id === id) finish(response.error);
    };
    const timer = setTimeout(() => finish('the dev server did not answer'), TIMEOUT);
    channel.on(SAVE_RESPONSE, onResponse);
    channel.emit(SAVE_REQUEST, { ...request, id } satisfies SaveRequest);
  });
}

/**
 * A page of GitHub or GitLab to commit the file, for a published Storybook. The code is left out if
 * it does not fit, and for existing files, which cannot be prefilled.
 */
export function createProposalLink(tracker: IssueTracker, file: string, code: string, exists: boolean) {
  const { provider, repository } = tracker;
  const base = `${repositoryUrl(repository)}${provider === 'gitlab' ? '/-' : ''}`;
  if (exists) return { href: `${base}/edit/main/${file}`, codeIncluded: false };

  const [fileParam, codeParam] =
    provider === 'gitlab' ? ['file_name', 'content'] : ['filename', 'value'];
  const params = new URLSearchParams({ [fileParam]: file });
  const empty = `${base}/new/main?${params}`;
  params.set(codeParam, code);
  const href = `${base}/new/main?${params}`;
  return href.length <= MAX_URL_LENGTH
    ? { href, codeIncluded: true }
    : { href: empty, codeIncluded: false };
}
