import { config } from './config.js';
import { handleCommand, parseCommand } from './commands.js';
import type Database from 'better-sqlite3';
import type { MoneroWalletClient } from './wallet.js';

export interface VectorMessage {
  id: string;
  communityId?: string;
  channelId?: string;
  authorNpub: string;
  authorName: string;
  text: string;
  replyTo?: string;
}

export interface VectorBridge {
  listen(handler: (msg: VectorMessage) => void): void;
  send(text: string, options?: { replyTo?: string }): Promise<void>;
}

const SELF_NPUB = 'npub1k965facy8u3hpvezf9kuza37ulec7r8698h0s2rtxv74jpelv3eq24c2wt';

export function createVectorBridge(): VectorBridge {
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
          console.error('Vector bridge poll error:', err);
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

export function startBot(db: Database.Database, wallet: MoneroWalletClient, bridge: VectorBridge): void {
  bridge.listen(async (msg) => {
    if (msg.authorNpub === SELF_NPUB) {
      // Ignore self.
      return;
    }
    if (config.vectorChannelId && msg.channelId !== config.vectorChannelId) return;
    if (config.vectorCommunityId && msg.communityId !== config.vectorCommunityId) return;

    const cmd = parseCommand(msg.text);
    if (!cmd) return;

    const reply = async (text: string) => {
      await bridge.send(text, { replyTo: msg.id });
    };

    await handleCommand(db, wallet, { npub: msg.authorNpub, displayName: msg.authorName, reply }, cmd);
  });
}
