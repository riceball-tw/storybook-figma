// Storybook compiles manager files with classic JSX, which needs React in scope.
import React from 'react';
import { AddonPanel } from 'storybook/internal/components';
import { addons, types } from 'storybook/manager-api';
import { CommentPanel, CommentPanelTitle } from './CommentPanel';
import type { PinsConfig } from './issue';
import { PinTool } from './PinTool';
import { createThreadStore } from './threadStore';

const ADDON_ID = 'pins';
const PANEL_ID = `${ADDON_ID}/panel`;

export function registerPins({ issues }: PinsConfig) {
  addons.register(ADDON_ID, () => {
    const store = createThreadStore(issues);
    store.start();

    addons.add(`${ADDON_ID}/tool`, {
      type: types.TOOL,
      title: 'Comment pins',
      // Composed Storybooks (refs) render on another origin without this overlay.
      match: ({ viewMode, tabId, refId }: { viewMode?: string; tabId?: string; refId?: string }) =>
        viewMode === 'story' && !tabId && !refId,
      render: () => <PinTool addonId={ADDON_ID} panelId={PANEL_ID} store={store} />,
    });
    addons.add(PANEL_ID, {
      type: types.PANEL,
      title: () => <CommentPanelTitle store={store} />,
      render: ({ active }) => (
        <AddonPanel active={active ?? false}>
          <CommentPanel tracker={issues} store={store} />
        </AddonPanel>
      ),
    });
  });
}
