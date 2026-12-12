import { createCompositionRoot, type CompositionRoot } from './composition-root.js';

let root: CompositionRoot | null = null;

export function getAppRoot(): CompositionRoot {
  if (!root) {
    root = createCompositionRoot();
  }
  return root;
}
