import { config } from '../config.js';
import { handleCommand, parseCommand } from '../commands.js';
import { SELF_NPUB, type VectorAdapter, type VectorMessage } from './types.js';

/**
 * Lazy import so the SDK is only loaded when this adapter is chosen.
 * The dynamic import is compatible with NodeNext ESM and avoids pulling
 * @nekosuneprojects/vector-sdk into every adapter bundle.
 */
async function loadSdk() {
  const sdk = await import('@nekosuneprojects/vector-sdk');
  return sdk;
}

export async function createSdkJsAdapter(): Promise<VectorAdapter> {
  const sdk = await loadSdk();

  const privateKey = config.vectorSdkPrivateKey;
  const relays = config.vectorSdkRelays;
  if (!privateKey || relays.length === 0) {
    throw new Error('VECTOR_SDK_PRIVATE_KEY and VECTOR_SDK_RELAYS must be set for sdk-js adapter');
  }

  const client = new sdk.VectorBotClient({
    privateKey,
    relays,
    profile: {
      name: config.vectorSdkBotName ?? 'xmrtipbot',
      displayName: config.vectorSdkBotDisplayName ?? 'XMR Tipbot',
      about: config.vectorSdkBotAbout ?? 'Monero tipbot for Vector. Stagenet-first, privacy-first.',
    },
    publishManifest: true,
    debug: config.logLevel === 'debug',
  });

  // Register slash commands. These are consumed by the SDK and never reach
  // the generic 'message' / 'community_message' handler below.
  client
    .command('tip', 'Send XMR from your tipbot balance to another user')
    .user('recipient', 'Recipient npub', true)
    .number('amount', 'Amount in XMR', true)
    .run(async (ctx) => {
      const recipient = ctx.str('recipient') ?? '';
      const amount = ctx.number('amount');
      if (!recipient || amount == null) {
        await ctx.reply('Usage: /tip <recipient> <amount>');
        return;
      }
      await routeSlashCommand(ctx, { name: 'tip', args: [recipient, amount.toString()] });
    });

  client
    .command('balance', 'Show your tipbot balance')
    .run(async (ctx) => {
      await routeSlashCommand(ctx, { name: 'balance', args: [] });
    });

  client
    .command('deposit', 'Get a Monero address to fund your account')
    .run(async (ctx) => {
      await routeSlashCommand(ctx, { name: 'deposit', args: [] });
    });

  client
    .command('withdraw', 'Withdraw XMR to an external wallet')
    .string('address', 'Destination Monero address', true)
    .number('amount', 'Amount in XMR', true)
    .run(async (ctx) => {
      const address = ctx.str('address') ?? '';
      const amount = ctx.number('amount');
      if (!address || amount == null) {
        await ctx.reply('Usage: /withdraw <address> <amount>');
        return;
      }
      await routeSlashCommand(ctx, { name: 'withdraw', args: [address, amount.toString()] });
    });

  client
    .command('help', 'Show available commands')
    .run(async (ctx) => {
      await routeSlashCommand(ctx, { name: 'help', args: [] });
    });

  await client.connect();

  // The adapter must expose listen/send, but the SDK is event-driven and
  // already connected. We keep a single handler reference and dispatch to it.
  let messageHandler: ((msg: VectorMessage) => void) | undefined;

  client.on('community_message', async (message: Record<string, unknown>) => {
    const authorNpub = String(message.authorNpub ?? message.author ?? '');
    if (authorNpub === SELF_NPUB) return;
    const communityId = message.communityId ? String(message.communityId) : undefined;
    const channelId = message.channelId ? String(message.channelId) : undefined;
    if (config.vectorCommunityId && communityId !== config.vectorCommunityId) return;
    if (config.vectorChannelId && channelId !== config.vectorChannelId) return;

    const text = typeof message.content === 'string' ? message.content : '';
    const cmd = parseCommand(text);
    if (!cmd) return;

    if (!messageHandler) return;
    messageHandler({
      id: String(message.id ?? crypto.randomUUID()),
      communityId,
      channelId,
      authorNpub,
      authorName: typeof message.authorName === 'string' ? message.authorName : authorNpub,
      text,
      replyTo: message.replyTo ? String(message.replyTo) : undefined,
    });
  });

  client.on('message', async (senderPubkey: string, tags: Record<string, unknown>, content: unknown) => {
    if (senderPubkey === SELF_NPUB) return;
    const text = typeof content === 'string' ? content : '';
    const cmd = parseCommand(text);
    if (!cmd) return;

    if (!messageHandler) return;
    messageHandler({
      id: tags.messageId ? String(tags.messageId) : crypto.randomUUID(),
      authorNpub: senderPubkey,
      authorName: senderPubkey,
      text,
      replyTo: tags.replyTo ? String(tags.replyTo) : undefined,
    });
  });

  return {
    listen(handler) {
      messageHandler = handler;
    },
    async send(text, options) {
      if (config.vectorCommunityId && config.vectorChannelId) {
        await client.sendCommunityMessage(config.vectorCommunityId, config.vectorChannelId, text, {
          replyTo: options?.replyTo ? { id: options.replyTo, author: SELF_NPUB } : undefined,
        });
        return;
      }
      // Fallback: if no community/channel is configured we cannot target a group,
      // so we no-op rather than spam DMs. The bot is designed for channel use.
      console.warn('[sdk-js] No VECTOR_COMMUNITY_ID + VECTOR_CHANNEL_ID configured; skipping send.');
    },
  };
}

/**
 * Bridge from SDK slash-command context to the existing prefix command pipeline.
 */
async function routeSlashCommand(
  ctx: {
    senderPubkey: string;
    senderDisplayName?: string;
    reply: (text: string) => Promise<boolean>;
    replyPrivately: (text: string) => Promise<boolean>;
    isGroup: boolean;
  },
  cmd: { name: string; args: string[] }
): Promise<void> {
  const reply = async (text: string) => {
    // Replies to slash commands in a group should stay private for balances,
    // addresses, and tx hashes. Public confirmation text is fine in-channel.
    if (cmd.name === 'balance' || cmd.name === 'deposit' || cmd.name === 'withdraw') {
      await ctx.replyPrivately(text);
      if (ctx.isGroup) {
        await ctx.reply('Sent you a DM with the details.');
      }
      return;
    }
    await ctx.reply(text);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { db, wallet } = (globalThis as any).__tipbot_runtime ?? {};
  if (!db || !wallet) {
    await reply('Bot runtime is not fully initialized yet. Try again in a moment.');
    return;
  }

  await handleCommand(db, wallet, { npub: ctx.senderPubkey, displayName: ctx.senderDisplayName ?? ctx.senderPubkey, reply }, cmd);
}
