import { config } from '../config.js';
import type { VectorAdapter } from './types.js';

/**
 * Placeholder adapter for Lucky's Vectiq.
 * Implement once the Vectiq API / webhook contract is known.
 */
export function createVectiqAdapter(): VectorAdapter {
  if (!config.vectorBridgeUrl || !config.vectorBridgeToken) {
    throw new Error('VECTOR_BRIDGE_URL and VECTOR_BRIDGE_TOKEN must be set for Vectiq adapter');
  }

  return {
    listen() {
      throw new Error('Vectiq adapter not yet implemented');
    },
    async send() {
      throw new Error('Vectiq adapter not yet implemented');
    },
  };
}
