import { config } from '../config.js';
import type { VectorAdapter } from './types.js';

/**
 * Placeholder adapter for AIO (All-in-One Vector bot framework).
 * Implement once the AIO incoming/outgoing message contract is known.
 */
export function createAioAdapter(): VectorAdapter {
  if (!config.vectorBridgeUrl || !config.vectorBridgeToken) {
    throw new Error('VECTOR_BRIDGE_URL and VECTOR_BRIDGE_TOKEN must be set for AIO adapter');
  }

  return {
    listen() {
      throw new Error('AIO adapter not yet implemented');
    },
    async send() {
      throw new Error('AIO adapter not yet implemented');
    },
  };
}
