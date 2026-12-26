# storybook-addon-issue-comments

Pin comments to your stories, like in Figma. Every comment is a GitHub or GitLab issue, so there is
no backend to run, and it works in a published, static Storybook.

- **Pin a point or drag a section.** Each one has its own link to share.
- **See open comments on the story**, with their replies. Closing the issue removes the pin.
- **Let an agent fix them.** A command prints the comments with the source files they are about.

[See it live](https://riceball-tw.github.io/storybook-figma/)

## Setup

Needs Storybook 10.2 or later. Works with any framework.

```sh
npm install --save-dev storybook-addon-issue-comments
```

```ts
// .storybook/main.ts
export default {
  // ...
  addons: ['storybook-addon-issue-comments'],
};
```

That is all if the git remote `origin` is on GitHub or GitLab. To use another repository:

```ts
addons: [
  {
    name: 'storybook-addon-issue-comments',
    options: { repository: 'https://github.com/you/your-repo' },
  },
],
```

| Option | |
| --- | --- |
| `repository` | Web address of the repository. Self-hosted servers work too. |
| `provider` | `'github'` or `'gitlab'`. Only needed if the address does not contain either. |

## Use

1. Press the comment button in the toolbar, or <kbd>Alt</kbd> <kbd>C</kbd>. Click on the story, or
   drag to mark a section.
2. Write the comment, and press **Create GitHub issue**. Submit the prefilled issue in the window
   that opens, and close it.

Publish your Storybook, so that others can open the link in the issue.

## Fix comments with an agent

```sh
npx --no storybook-addon-issue-comments       # all open comments, as JSON
npx --no storybook-addon-issue-comments 12    # the one of issue 12
```

Each comment comes with its replies, the story file, the component file and the pinned element. Only
people in the project are included, as anyone can comment on a public repository.

It uses `GITHUB_TOKEN` or `GITLAB_TOKEN`, or else the login of `gh` or `glab`. GitLab always needs
one of these.

For Claude Code, there is a skill that opens a pull request for each comment. Copy it to your
project, then type `/fix-pins`:

```sh
mkdir -p .claude/skills
cp -R node_modules/storybook-addon-issue-comments/skills/fix-pins .claude/skills/
```

## Good to know

- **Private repositories:** comments can be created, but existing ones do not show up, because
  Storybook reads them without a login.
- **The address of the repository is part of the published Storybook.** Credentials are not.
- GitHub allows 60 requests per hour without a login, shared by everyone on the same network.

## License

MIT
