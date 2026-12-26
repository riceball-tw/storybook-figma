import { execFileSync } from 'node:child_process';
import { type IssueTracker, repositoryUrl } from './issue.ts';

/** Options of the addon in Storybook's main config. */
export interface AddonOptions {
  /** Address of the repository that gets the issues. Defaults to the git remote `origin`. */
  repository?: string;
  /** Only needed if the address does not tell, as with some self-hosted servers. */
  provider?: IssueTracker['provider'];
  /**
   * Save the comments in the build, to show those of a private repository. Everyone who can open
   * the published Storybook can read them.
   */
  publishComments?: boolean;
}

/** Undefined if nothing is set and git does not know either. */
export function resolveTracker(options: AddonOptions, directory: string): IssueTracker | undefined {
  const { repository = findRemote(directory) } = options;
  if (!repository) return undefined;

  const url = toWebAddress(repository);
  const provider = options.provider ?? (url && guessProvider(url));
  if (url && (provider === 'github' || provider === 'gitlab')) return { provider, repository: url };

  // A remote that is a folder or another service is fine, a wrong option is not.
  if (!options.repository && !options.provider) return undefined;
  throw new Error(
    url
      ? `storybook-addon-issue-comments: set the "provider" option to "github" or "gitlab" for ${url}`
      : 'storybook-addon-issue-comments: the "repository" option has to be a web address',
  );
}

/**
 * The web address for any way to write a git remote. This ends up in the published Storybook, so
 * credentials must not get through: GitLab's CI, for one, puts a token in the remote.
 */
export function toWebAddress(remote: string): string | null {
  if (!remote.includes('://')) {
    // git@host:path, the short form for SSH. A single letter is a Windows drive.
    const [, host, path] = /^(?:[^@/\\]+@)?([^:/\\]{2,}):\/?([^\\]+)$/.exec(remote) ?? [];
    return host ? webAddress('https:', host, `/${path}`) : null;
  }
  if (!URL.canParse(remote)) return null;
  const { protocol, host, hostname, pathname } = new URL(remote);
  if (protocol === 'http:' || protocol === 'https:') return webAddress(protocol, host, pathname);
  // The port is the one of the SSH server.
  if (protocol === 'ssh:' || protocol === 'git:') return webAddress('https:', hostname, pathname);
  return null;
}

function webAddress(protocol: string, host: string, path: string) {
  // People with several accounts use host aliases such as "github.com-work".
  const realHost = host.replace(/^(github|gitlab)\.com[-_].*$/, '$1.com');
  return repositoryUrl(`${protocol}//${realHost}${path}`);
}

function guessProvider(url: string): IssueTracker['provider'] | undefined {
  const { hostname } = new URL(url);
  if (hostname.includes('gitlab')) return 'gitlab';
  return hostname.includes('github') ? 'github' : undefined;
}

function findRemote(directory: string): string | undefined {
  try {
    const args = ['remote', 'get-url', 'origin'];
    return execFileSync('git', args, {
      cwd: directory,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined; // Not a git repository, or without this remote.
  }
}
