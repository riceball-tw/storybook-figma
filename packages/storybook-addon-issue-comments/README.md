# storybook-addon-issue-comments

Pin comments to your stories, like in Figma. Every comment is a GitHub or GitLab issue, so there is
no backend to run, and it works in a published, static Storybook.

[![A pin is dropped on a button in Storybook, becomes a GitHub issue, and the button gets fixed](https://raw.githubusercontent.com/riceball-tw/storybook-addon-issue-comments/main/.github/assets/demo.gif)](https://github.com/riceball-tw/storybook-addon-issue-comments/blob/main/.github/assets/demo.mp4)

- **Pin a point or drag a section.** Each one has its own link to share.
- **See open comments on the story**, with their replies. Closing the issue removes the pin.
- **Let an agent fix them.** From your terminal, or by mentioning `@claude` in a comment (GitLab).

[See it live](https://riceball-tw.github.io/storybook-addon-issue-comments/)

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

## Fix comments in GitLab CI

Write `@claude` in a comment or a reply, such as "@claude make this blue". A CI job then lets Claude
change the code, opens a merge request with screenshots from before and after, and replies next to
the pin. Mention it again to continue: "@claude a bit darker" adds to the same merge request.

A person reviews and merges. Merging closes the issue, which removes the pin.

### Setup

1. Copy the job into your `.gitlab-ci.yml`. It assumes npm, so change that line if needed:

   ```sh
   cat node_modules/storybook-addon-issue-comments/ci/gitlab.yml >> .gitlab-ci.yml
   ```

2. Add two variables in **Settings > CI/CD > Variables**. Make both **masked** and **protected**.
   Without the latter, code in any branch can read them:

   | Variable | |
   | --- | --- |
   | `GITLAB_TOKEN` | A project access token with the role Developer and the scope `api`. |
   | `ANTHROPIC_API_KEY` | From the Claude Console. For Amazon Bedrock or Google Cloud, see [Claude Code's documentation](https://code.claude.com/docs/en/gitlab-ci-cd). |

3. Add a trigger token in **Settings > CI/CD > Pipeline trigger tokens**.
4. Add a webhook in **Settings > Webhooks** for **Comments** and **Issues events**. Use the ID of the
   project, its default branch and the trigger token:

   ```
   https://gitlab.example.com/api/v4/projects/<id>/ref/main/trigger/pipeline?token=<trigger token>
   ```

Every comment in the project starts a pipeline, which ends early if it does not mention `@claude`.
Jobs without `rules` run in it as well. To keep them out, give them
`rules: [{ if: $CI_PIPELINE_SOURCE != "trigger" }]`.

### On your own server

- **GitLab blocks webhooks to itself by default.** An administrator can allow them in
  **Admin > Settings > Network > Outbound requests**. If that is not possible, skip steps 3 and 4,
  and add a pipeline schedule for the default branch instead. It looks for new mentions each time.
- **The runner has to reach Claude**, directly or through a proxy: set `HTTPS_PROXY`, and add your
  GitLab server to `NO_PROXY`. The job also downloads a Docker image and npm packages.
- **Code leaves your network.** Claude gets the comments and the files it reads.

### Limits

- Everyone who is a member of the project can start it, whatever their role. Each comment may cost up
  to $2, or what you set with `--max-budget`.
- Claude can edit files, but not run commands. It has no access to GitLab, and changes to CI,
  dependencies, config files and hidden files are refused. Your tests run in the merge request.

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
