import { config } from '../config.js';
import type { VectorAdapter, VectorMessage } from './types.js';

export function createHttpBridgeAdapter(): VectorAdapter {
  if (!config.vectorBridgeUrl || !config.vectorBridgeToken) {
    throw new Error('VECTOR_BRIDGE_URL and VECTOR_BRIDGE_TOKEN must be set');
  }

  const baseUrl = config.vectorBridgeUrl.replace(/\/$/, '');

  return {
    listen(handler) {
      // Poll-based fallback for simple bridge APIs.
      // In production, prefer WebSocket/SSE.
      let lastSeen = 0;
      const poll = async () => {
        try {
          const res = await fetch(`${baseUrl}/messages?since=${lastSeen}`, {
            headers: { Authorization: `Bearer ${config.vectorBridgeToken}` },
          });
          if (!res.ok) throw new Error(`Bridge poll ${res.status}`);
          const messages = (await res.json()) as VectorMessage[];
          for (const msg of messages) {
            if (Number(msg.id) > lastSeen) lastSeen = Number(msg.id);
            handler(msg);
          }
        } catch (err) {
          console.error('[http-bridge] poll error:', err);
        }
        setTimeout(poll, 3000);
      };
      poll();
    },

    async send(text, options) {
      const res = await fetch(`${baseUrl}/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.vectorBridgeToken}`,
        },
        body: JSON.stringify({ text, reply_to: options?.replyTo }),
      });
      if (!res.ok) throw new Error(`Bridge send ${res.status}: ${await res.text()}`);
    },
  };
}
