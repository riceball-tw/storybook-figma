import * as theming from 'storybook/theming';

/**
 * Storybook 11 keeps the types of `styled` in `storybook/theming/emotion`, which 10 does not have.
 * At runtime, `storybook/theming` works in both.
 */
export const { styled } = theming as unknown as typeof import('storybook/theming/emotion');
