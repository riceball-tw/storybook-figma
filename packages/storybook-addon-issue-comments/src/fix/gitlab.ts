import { readFile } from 'node:fs/promises';
import { type IssueTracker, repositoryUrl } from '../issue.ts';
import { AGENT_MARK, projectApi } from '../threads.ts';

export interface MergeRequest {
  iid: number;
  web_url: string;
}

export type GitLab = ReturnType<typeof createGitLab>;

/** What the job does in GitLab. The token needs the role Developer and the scope `api`. */
export function createGitLab(tracker: IssueTracker, token: string) {
  const api = projectApi(tracker);

  async function send<T>(method: string, path: string, content?: object | FormData): Promise<T> {
    const isForm = content instanceof FormData;
    const response = await fetch(`${api}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(content && !isForm && { 'content-type': 'application/json' }),
      },
      body: isForm ? content : content && JSON.stringify(content),
    });
    if (!response.ok) {
      const reason = (await response.text()).slice(0, 300);
      throw new Error(`GitLab refused ${method} ${path} with ${response.status}: ${reason}`);
    }
    return response.json();
  }

  return {
    async reply(issue: string, text: string): Promise<number> {
      const note = await send<{ id: number }>('POST', `/issues/${issue}/notes`, {
        body: `${text}\n\n${AGENT_MARK}`,
      });
      return note.id;
    },
    editReply: (issue: string, noteId: number, text: string) =>
      send('PUT', `/issues/${issue}/notes/${noteId}`, { body: `${text}\n\n${AGENT_MARK}` }),
    async findMergeRequest(branch: string): Promise<MergeRequest | undefined> {
      const params = new URLSearchParams({ state: 'opened', source_branch: branch });
      return (await send<MergeRequest[]>('GET', `/merge_requests?${params}`))[0];
    },
    createMergeRequest: (request: {
      source_branch: string;
      target_branch: string;
      title: string;
      description: string;
    }) =>
      send<MergeRequest>('POST', '/merge_requests', { ...request, remove_source_branch: true }),
    commentMergeRequest: ({ iid }: MergeRequest, body: string) =>
      send('POST', `/merge_requests/${iid}/notes`, { body }),
    /** Returns the Markdown that shows the image. */
    async upload(file: string, name: string): Promise<string> {
      const form = new FormData();
      form.set('file', new Blob([await readFile(file)], { type: 'image/png' }), name);
      return (await send<{ markdown: string }>('POST', '/uploads', form)).markdown;
    },
    remote: {
      url: `${repositoryUrl(tracker.repository)}.git`,
      token,
    },
  };
}
