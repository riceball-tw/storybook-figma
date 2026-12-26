// Storybook compiles manager files with classic JSX, which needs React in scope.
import React from 'react';
import { AddonPanel } from 'storybook/internal/components';
import { addons, types } from 'storybook/manager-api';
import { CommentPanel, CommentPanelTitle } from './CommentPanel.tsx';
import { PinTool } from './PinTool.tsx';
import './settings.ts';
import { createThreadStore } from './threadStore.ts';

const ADDON_ID = 'issue-comments';
const PANEL_ID = `${ADDON_ID}/panel`;

addons.register(ADDON_ID, () => {
  const settings = window.ISSUE_COMMENTS ?? {};
  const { tracker } = settings;
  const store = createThreadStore(settings);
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
        <CommentPanel tracker={tracker} store={store} />
      </AddonPanel>
    ),
  });
});
