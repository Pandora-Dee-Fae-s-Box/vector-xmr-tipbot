import { z } from 'zod';
import Database from 'better-sqlite3';
import { config, piconeroToXmr, xmrToPiconero } from './config.js';
import { adjustBalance, getOrCreateUser, recordTransaction, setDepositAddress } from './db.js';
import type { MoneroWalletClient } from './wallet.js';

export interface CommandContext {
  npub: string;
  displayName: string;
  reply: (text: string) => Promise<void> | void;
}

export interface ParsedCommand {
  name: string;
  args: string[];
}

export function parseCommand(text: string): ParsedCommand | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith(config.commandPrefix)) return null;
  const withoutPrefix = trimmed.slice(config.commandPrefix.length).trim();
  if (!withoutPrefix) return null;
  const parts = withoutPrefix.split(/\s+/);
  return { name: parts[0].toLowerCase(), args: parts.slice(1) };
}

export async function handleCommand(
  db: Database.Database,
  wallet: MoneroWalletClient,
  ctx: CommandContext,
  cmd: ParsedCommand
): Promise<void> {
  switch (cmd.name) {
    case 'help':
      return help(ctx);
    case 'balance':
      return balance(db, ctx);
    case 'deposit':
      return deposit(db, wallet, ctx);
    case 'tip':
      return tip(db, ctx, cmd.args);
    case 'withdraw':
      return withdraw(db, wallet, ctx, cmd.args);
    default:
      await ctx.reply(`Unknown command \`${config.commandPrefix}${cmd.name}\`. Try \`${config.commandPrefix}help\`.`);
  }
}

async function help(ctx: CommandContext): Promise<void> {
  await ctx.reply(`Available commands:
- \`${config.commandPrefix}balance\` — show your tipbot balance
- \`${config.commandPrefix}deposit\` — get an address to fund your account
- \`${config.commandPrefix}tip @npub <amount>\` — send XMR to another user
- \`${config.commandPrefix}withdraw <address> <amount>\` — withdraw to an external wallet
- \`${config.commandPrefix}help\` — this message`);
}

async function balance(db: Database.Database, ctx: CommandContext): Promise<void> {
  const user = getOrCreateUser(db, ctx.npub);
  const xmr = piconeroToXmr(user.balancePiconero);
  await ctx.reply(`Your balance: **${xmr.toFixed(12)} XMR**`);
}

async function deposit(db: Database.Database, wallet: MoneroWalletClient, ctx: CommandContext): Promise<void> {
  const user = getOrCreateUser(db, ctx.npub);
  let address = user.depositAddress;
  if (!address) {
    address = await wallet.createAddress(ctx.npub);
    setDepositAddress(db, ctx.npub, address);
  }
  await ctx.reply(`Send XMR to this address to fund your tipbot balance:\n\`${address}\``);
}

const tipSchema = z.tuple([z.string().startsWith('npub'), z.coerce.number().positive()]);

async function tip(db: Database.Database, ctx: CommandContext, args: string[]): Promise<void> {
  const parsed = tipSchema.safeParse(args);
  if (!parsed.success) {
    await ctx.reply(`Usage: \`${config.commandPrefix}tip @npub <amount>\``);
    return;
  }
  const [recipientNpub, amountXmr] = parsed.data;
  if (recipientNpub === ctx.npub) {
    await ctx.reply("You can't tip yourself.");
    return;
  }
  if (amountXmr < config.minTipXmr) {
    await ctx.reply(`Minimum tip is ${config.minTipXmr} XMR.`);
    return;
  }

  const amountPiconero = xmrToPiconero(amountXmr);
  const sender = getOrCreateUser(db, ctx.npub);
  if (sender.balancePiconero < amountPiconero) {
    await ctx.reply(`Insufficient balance. You have ${piconeroToXmr(sender.balancePiconero).toFixed(12)} XMR.`);
    return;
  }

  adjustBalance(db, ctx.npub, -amountPiconero);
  adjustBalance(db, recipientNpub, amountPiconero);
  recordTransaction(db, {
    type: 'tip',
    fromNpub: ctx.npub,
    toNpub: recipientNpub,
    amountPiconero,
    txHash: null,
    confirmations: 0,
    status: 'confirmed',
  });

  await ctx.reply(`Tipped ${amountXmr} XMR to ${recipientNpub}.`);
}

const withdrawSchema = z.tuple([z.string().min(95).max(106), z.coerce.number().positive()]);

async function withdraw(
  db: Database.Database,
  wallet: MoneroWalletClient,
  ctx: CommandContext,
  args: string[]
): Promise<void> {
  const parsed = withdrawSchema.safeParse(args);
  if (!parsed.success) {
    await ctx.reply(`Usage: \`${config.commandPrefix}withdraw <address> <amount>\``);
    return;
  }
  const [address, amountXmr] = parsed.data;
  if (amountXmr < config.dustThresholdXmr) {
    await ctx.reply(`Amount below dust threshold (${config.dustThresholdXmr} XMR).`);
    return;
  }

  const amountPiconero = xmrToPiconero(amountXmr);
  const user = getOrCreateUser(db, ctx.npub);
  if (user.balancePiconero < amountPiconero) {
    await ctx.reply(`Insufficient balance. You have ${piconeroToXmr(user.balancePiconero).toFixed(12)} XMR.`);
    return;
  }

  const txHash = await wallet.transfer(address, amountPiconero);
  adjustBalance(db, ctx.npub, -amountPiconero);
  recordTransaction(db, {
    type: 'withdraw',
    fromNpub: ctx.npub,
    toNpub: null,
    amountPiconero,
    txHash,
    confirmations: 0,
    status: 'pending',
  });

  await ctx.reply(`Withdrawal of ${amountXmr} XMR initiated.\nTx hash: \`${txHash}\``);
}
