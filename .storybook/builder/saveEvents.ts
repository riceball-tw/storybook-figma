/** Channel messages between the builder and the Storybook dev server. */
export const SAVE_REQUEST = 'demo-builder/save-request';
export const SAVE_RESPONSE = 'demo-builder/save-response';

export interface SaveRequest {
  id: string;
  name: string;
  code: string;
  /** Without it, an existing file is left alone. */
  overwrite: boolean;
}

export interface SaveResponse {
  id: string;
  error: string | null;
}
