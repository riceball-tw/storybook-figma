# storybook-addon-issue-comments

Pin comments to your Storybook stories, like in Figma. Every comment is a GitHub or GitLab issue, so
there is no backend to run, and it works in a published, static Storybook.

[![A pin is dropped on a button in Storybook, becomes a GitHub issue, and the button gets fixed](.github/assets/demo.gif)](https://github.com/riceball-tw/storybook-addon-issue-comments/blob/main/.github/assets/demo.mp4)

**[Try the demo](https://riceball-tw.github.io/storybook-addon-issue-comments/)** · **[Read the documentation](packages/storybook-addon-issue-comments/README.md)**

- **Pin a point or drag a section** of any story, and share the link.
- **See open comments on the story**, with their replies. Closing the issue removes the pin.
- **Let an agent fix them**, from your terminal or in GitLab CI. Optional.

## Install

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

It uses the repository of your git remote `origin`. The
[documentation](packages/storybook-addon-issue-comments/README.md) covers other repositories, private
ones, and agents.

## Development

```sh
pnpm install
pnpm storybook    # the demo, with the addon from this repository
pnpm typecheck
pnpm test:e2e     # needs a browser once: pnpm exec playwright install chromium
```

| | |
| --- | --- |
| [`packages/storybook-addon-issue-comments`](packages/storybook-addon-issue-comments) | The addon |
| [`src`](src), [`.storybook`](.storybook) | The demo Storybook |
| [`e2e`](e2e) | Tests in a real browser |

## License

[MIT](LICENSE)
