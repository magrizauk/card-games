/// <reference lib="webworker" />
// Runs the "no more useful moves" search off the main thread, so it can never stall an animation.
import { isStuck } from './stuck';
import type { SolitaireState } from './types';

self.onmessage = (e: MessageEvent<{ id: number; state: SolitaireState }>) => {
  self.postMessage({ id: e.data.id, stuck: isStuck(e.data.state) });
};
