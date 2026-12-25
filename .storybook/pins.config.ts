import type { PinsConfig } from './pins/issue';

export default {
  // Where the "Create issue" button in the Comments panel goes. Examples:
  // issues: { provider: 'github', repository: 'https://github.com/your-org/your-repo' },
  // issues: { provider: 'gitlab', repository: 'https://gitlab.example.com/your-group/your-repo' },
} satisfies PinsConfig;
