import { config } from '../config.js';
import { handleCommand, parseCommand } from '../commands.js';
import type Database from 'better-sqlite3';
import type { MoneroWalletClient } from '../wallet.js';
import { createHttpBridgeAdapter } from './http-bridge.js';
import { createSdkJsAdapter } from './sdk-js.js';
import type { VectorAdapter } from './types.js';
import { SELF_NPUB } from './types.js';

export type { VectorAdapter, VectorMessage } from './types.js';
export { createHttpBridgeAdapter } from './http-bridge.js';
export { createSdkJsAdapter } from './sdk-js.js';

export async function createVectorAdapter(): Promise<VectorAdapter> {
  const adapterType = config.vectorAdapterType ?? 'http-bridge';
  switch (adapterType) {
    case 'http-bridge':
      return createHttpBridgeAdapter();
    case 'sdk-js':
      return createSdkJsAdapter();
    default:
      throw new Error(`Unknown VECTOR_ADAPTER_TYPE: ${adapterType}`);
  }
}

export function startBot(db: Database.Database, wallet: MoneroWalletClient, adapter: VectorAdapter): void {
  adapter.listen(async (msg) => {
    if (msg.authorNpub === SELF_NPUB) {
      // Ignore self.
      return;
    }
    if (config.vectorChannelId && msg.channelId !== config.vectorChannelId) return;
    if (config.vectorCommunityId && msg.communityId !== config.vectorCommunityId) return;

    const cmd = parseCommand(msg.text);
    if (!cmd) return;

    const reply = async (text: string) => {
      await adapter.send(text, { replyTo: msg.id });
    };

    await handleCommand(db, wallet, { npub: msg.authorNpub, displayName: msg.authorName, reply }, cmd);
  });
}
