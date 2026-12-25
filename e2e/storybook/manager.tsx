import type { IssueTracker } from '../../.storybook/pins/issue';
import { registerPins } from '../../.storybook/pins/manager';

declare global {
  interface Window {
    /** Set by tests before the page loads, to cover each provider with one build. */
    E2E_ISSUES?: IssueTracker;
  }
}

registerPins({ issues: window.E2E_ISSUES });
