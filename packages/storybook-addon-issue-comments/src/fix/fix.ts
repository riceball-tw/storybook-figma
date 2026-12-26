import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IssueTracker } from '../issue.ts';
import { readStoryIndex } from '../storybook.ts';
import { type Task, fetchTasks } from '../tasks.ts';
import { type ClaudeOptions, askClaude } from './claude.ts';
import { createGit } from './git.ts';
import { type GitLab, createGitLab } from './gitlab.ts';
import { takeScreenshot } from './screenshot.ts';

export interface FixOptions extends Pick<ClaudeOptions, 'model' | 'maxBudget'> {
  tracker: IssueTracker;
  configDir: string;
  token: string;
  /** The word that asks for a fix, e.g. "@claude". */
  mention: string;
  /** Where merge requests go. */
  targetBranch: string;
}

/**
 * Fixes comments in which someone in the project asks for it, with a merge request for each. What
 * is left to do follows from the replies alone, so it does not matter what starts this, or how often.
 */
export async function fixComments(options: FixOptions) {
  const { tracker, configDir, token, mention } = options;
  const { tasks } = await fetchTasks(tracker, readStoryIndex(configDir), token, mention);
  console.log(tasks.length === 0 ? `No comment asks for ${mention}.` : `${tasks.length} to fix.`);

  const gitlab = createGitLab(tracker, token);
  const git = createGit(process.cwd(), gitlab.remote);
  let hasFailed = false;
  for (const task of tasks) {
    console.log(`\n#${task.issue}: ${task.comment}`);
    // Comes first, because a comment without an answer is tried again, and that costs money.
    const reply = await gitlab.reply(task.issue, 'Working on it.');
    let answer: string;
    try {
      answer = await fixTask(task, git, gitlab, options);
    } catch (error) {
      hasFailed = true;
      console.error(error);
      answer = `This did not work. Mention me again to retry. ${process.env.CI_JOB_URL ?? ''}`.trim();
    }
    console.log(answer);
    await gitlab.editReply(task.issue, reply, toPlainText(answer, mention));
  }
  return !hasFailed;
}

async function fixTask(
  task: Task,
  git: ReturnType<typeof createGit>,
  gitlab: GitLab,
  { configDir, model, maxBudget, mention, targetBranch }: FixOptions,
): Promise<string> {
  if (!task.story) return 'I cannot find this story. It was renamed or removed.';

  const { branch, mergeRequest } = await chooseBranch(`pin/${task.issue}`, git, gitlab);
  const screenshots = await mkdtemp(join(tmpdir(), 'issue-comments-'));
  let changes: string[] = [];
  try {
    if (mergeRequest) git.checkoutRemote(branch);
    const before = await takeScreenshot(task, configDir, join(screenshots, 'before.png'));

    // Installing dependencies may have left files that have nothing to do with the comment.
    const unrelated = new Set(git.listChanges());
    const answer = await askClaude(task, before, {
      directory: process.cwd(),
      screenshots,
      model,
      maxBudget,
    });
    const title = toPlainText(answer.title, mention)
      .replace(/^fix(\(.*?\))?: */i, '')
      .split('\n')[0]
      .slice(0, 100);
    const summary = toPlainText(answer.summary, mention);
    changes = git.listChanges().filter((file) => !unrelated.has(file));
    if (changes.length === 0) return summary;

    const refused = changes.filter(isProtected);
    if (refused.length > 0) {
      return `I did not do this, because it changes files that comments cannot change: ${refused.join(', ')}`;
    }

    const after = before && (await takeScreenshot(task, configDir, join(screenshots, 'after.png')));
    git.commitAndPush(changes, `fix: ${title}\n\n${summary}\n\nRefs #${task.issue}`, branch);

    const description = [summary, await compare(before, after, gitlab)].filter(Boolean).join('\n\n');
    if (mergeRequest) {
      await gitlab.commentMergeRequest(mergeRequest, description);
      return `${summary}\n\n${mergeRequest.web_url}`;
    }
    const created = await gitlab.createMergeRequest({
      source_branch: branch,
      target_branch: targetBranch,
      title: `fix: ${title}`,
      description: `${description}\n\nCloses #${task.issue}`,
    });
    return `${summary}\n\n${created.web_url}`;
  } finally {
    git.reset(changes);
    await rm(screenshots, { recursive: true, force: true });
  }
}

/** Continues an open merge request. Branches of closed ones stay as they are. */
async function chooseBranch(name: string, git: ReturnType<typeof createGit>, gitlab: GitLab) {
  const branches = git.findBranches(name);
  for (const branch of branches) {
    const mergeRequest = await gitlab.findMergeRequest(branch);
    if (mergeRequest) return { branch, mergeRequest };
  }
  if (branches.length === 0) return { branch: name };
  const last = Number(branches[0].slice(name.length + 1) || 1);
  return { branch: `${name}-${last + 1}` };
}

async function compare(before: string | null, after: string | null, gitlab: GitLab) {
  if (!before || !after) return '';
  const images = [await gitlab.upload(before, 'before.png'), await gitlab.upload(after, 'after.png')];
  return `| Before | After |\n| --- | --- |\n| ${images.join(' | ')} |`;
}

/**
 * Files that decide what runs in CI and on the machines of others. The job itself runs some of them
 * for the second screenshot, next to its tokens.
 */
export const isProtected = (file: string) =>
  /(^|\/)\.(?!storybook\/)/.test(file) ||
  /(^|\/)(\.storybook\/main|[^/]+\.config)\.[^/]+$/.test(file) ||
  /(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|yarn\.lock|bun\.lockb?|Dockerfile[^/]*|Makefile|CLAUDE\.md|AGENTS\.md)$/i.test(
    file,
  );

/** GitLab runs lines such as "/merge" as commands, and a mention would start the next round. */
export const toPlainText = (text: string, mention: string) =>
  text
    .replaceAll('<!--', '')
    .replace(/^(\s*)\//gm, '$1\\/')
    .split(mention)
    .join(mention.replace(/^@/, ''))
    .trim();
