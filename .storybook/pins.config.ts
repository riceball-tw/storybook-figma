import type { PinsConfig } from './pins/issue';

export default {
  // Where the "Create issue" button in the Comments panel goes. For GitLab, including self-hosted:
  // { provider: 'gitlab', repository: 'https://gitlab.example.com/your-group/your-repo' }
  issues: { provider: 'github', repository: 'https://github.com/riceball-tw/storybook-figma' },
} satisfies PinsConfig;
