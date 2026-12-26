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
| `publishComments` | For private repositories, see [below](#private-repositories). Off by default. |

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

## Private repositories

**In `storybook dev`**, comments show up if you are signed in to `gh` or `glab`, or have set
`GITHUB_TOKEN` or `GITLAB_TOKEN`. Only your own machine can see them, and the token stays out of the
browser.

**In a published Storybook**, the browser has no access to a private repository. Instead,
`storybook build` can fetch the open comments and save them as files in the site. They are as recent
as the last build:

```ts
options: { publishComments: true }
```

> [!WARNING]
> Everyone who can open the published Storybook can then read the open comments and their replies.
> GitHub Pages sites are usually public, even if the repository is private. Only use this if your
> Storybook is behind a login, or if the comments are not sensitive.

Confidential issues and internal notes of GitLab are never included.

The build needs a token that can read issues. New comments show up after the next build, so let them
start one. In GitHub Actions:

```yaml
on:
  push:
    branches: [main]
  issues:
    types: [opened, edited, closed, reopened, deleted]
  issue_comment:
    types: [created, edited, deleted]

permissions:
  contents: read
  issues: read

jobs:
  build:
    # Skip issues that have nothing to do with Storybook.
    if: github.event_name == 'push' || contains(github.event.issue.body, 'pin=')
    runs-on: ubuntu-latest
    steps:
      # ...
      - run: npx storybook build
        env:
          GITHUB_TOKEN: ${{ github.token }}
```

In GitLab CI, add a project access token with the scope `read_api` as the masked variable
`GITLAB_TOKEN`. To rebuild for new comments, use a pipeline schedule, or a webhook that triggers a
pipeline.

## Good to know

- **The address of the repository is part of the published Storybook.** Credentials are not.
- GitHub allows 60 requests per hour without a login, shared by everyone on the same network.

## License

MIT
