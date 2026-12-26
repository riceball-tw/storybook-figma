/** Access to the repository. Only the code that talks to GitLab gets it. */
const REPOSITORY_SECRETS = /^(GITLAB|GITHUB|GH|GLAB|NPM|NODE_AUTH)_.*TOKEN$|^CI_.*(TOKEN|PASSWORD|JWT.*)$/;

/** Access to Claude, directly or through a cloud provider. */
const CLAUDE_SECRETS = /^(ANTHROPIC|CLAUDE|AWS|GOOGLE|VERTEX|AZURE)_/;

const without = (...patterns: RegExp[]) =>
  Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !patterns.some((pattern) => pattern.test(name))),
  );

export const claudeEnvironment = () => without(REPOSITORY_SECRETS);

/** For programs that run code of the project, which Claude may have changed. */
export const projectEnvironment = () => without(REPOSITORY_SECRETS, CLAUDE_SECRETS);
