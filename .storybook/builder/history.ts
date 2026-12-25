import { useReducer } from 'react';
import type { DemoNode } from './tree';

export interface Demo {
  name: string;
  /** The story file this demo was opened from or saved to. */
  file: string | null;
  nodes: DemoNode[];
}

interface History {
  past: Demo[];
  present: Demo;
  future: Demo[];
  lastEdit: string | null;
}

type Action =
  | { type: 'change'; demo: Demo; edit: string | null }
  /** Not undoable, as saving a file is not either. */
  | { type: 'saved'; file: string }
  | { type: 'undo' }
  | { type: 'redo' };

function reduce(state: History, action: Action): History {
  const { past, present, future } = state;
  switch (action.type) {
    case 'change': {
      // Typing in one field is a single step.
      const isSameEdit = action.edit !== null && action.edit === state.lastEdit;
      return {
        past: isSameEdit ? past : [...past, present],
        present: action.demo,
        future: [],
        lastEdit: action.edit,
      };
    }
    case 'saved':
      return { ...state, present: { ...present, file: action.file }, lastEdit: null };
    case 'undo':
      if (past.length === 0) return state;
      return {
        past: past.slice(0, -1),
        present: past[past.length - 1],
        future: [present, ...future],
        lastEdit: null,
      };
    case 'redo':
      if (future.length === 0) return state;
      return {
        past: [...past, present],
        present: future[0],
        future: future.slice(1),
        lastEdit: null,
      };
  }
}

export function useDemoHistory(initial: () => Demo) {
  const [state, dispatch] = useReducer(reduce, null, () => ({
    past: [],
    present: initial(),
    future: [],
    lastEdit: null,
  }));
  return {
    demo: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    /** Consecutive changes with the same `edit` are undone together. */
    change: (changes: Partial<Demo>, edit: string | null = null) =>
      dispatch({ type: 'change', demo: { ...state.present, ...changes }, edit }),
    markSaved: (file: string) => dispatch({ type: 'saved', file }),
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
  };
}
