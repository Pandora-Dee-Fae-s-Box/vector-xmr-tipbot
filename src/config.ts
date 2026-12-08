import 'dotenv/config';
import { z } from 'zod';

const configSchema = z.object({
  moneroRpcUrl: z.string().url().default('http://127.0.0.1:38083/json_rpc'),
  moneroNetwork: z.enum(['mainnet', 'stagenet', 'testnet']).default('stagenet'),
  vectorAdapterType: z.enum(['http-bridge', 'vectiq', 'aio']).default('http-bridge'),
  vectorBridgeUrl: z.string().url().optional(),
  vectorBridgeToken: z.string().min(1).optional(),
  vectorCommunityId: z.string().optional(),
  vectorChannelId: z.string().optional(),
  commandPrefix: z.string().default('!'),
  minTipXmr: z.coerce.number().positive().default(0.001),
  dustThresholdXmr: z.coerce.number().nonnegative().default(0.0001),
  confirmationsRequired: z.coerce.number().int().nonnegative().default(10),
  databasePath: z.string().default('./data/tipbot.db'),
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type Config = z.infer<typeof configSchema>;

export const config = configSchema.parse({
  moneroRpcUrl: process.env.MONERO_RPC_URL,
  moneroNetwork: process.env.MONERO_NETWORK,
  vectorAdapterType: process.env.VECTOR_ADAPTER_TYPE,
  vectorBridgeUrl: process.env.VECTOR_BRIDGE_URL,
  vectorBridgeToken: process.env.VECTOR_BRIDGE_TOKEN,
  vectorCommunityId: process.env.VECTOR_COMMUNITY_ID,
  vectorChannelId: process.env.VECTOR_CHANNEL_ID,
  commandPrefix: process.env.TIPBOT_COMMAND_PREFIX,
  minTipXmr: process.env.TIPBOT_MIN_TIP_XMR,
  dustThresholdXmr: process.env.TIPBOT_DUST_THRESHOLD_XMR,
  confirmationsRequired: process.env.TIPBOT_CONFIRMATIONS_REQUIRED,
  databasePath: process.env.DATABASE_PATH,
  logLevel: process.env.LOG_LEVEL,
});

export function xmrToPiconero(xmr: number): bigint {
  return BigInt(Math.round(xmr * 1e12));
}

export function piconeroToXmr(piconero: bigint): number {
  return Number(piconero) / 1e12;
}
