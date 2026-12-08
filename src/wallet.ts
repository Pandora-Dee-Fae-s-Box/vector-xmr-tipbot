import { config, piconeroToXmr } from './config.js';

export interface MoneroWalletClient {
  createAddress(label: string): Promise<string>;
  transfer(address: string, amountPiconero: bigint): Promise<string>;
  getBalance(): Promise<{ unlocked: bigint; total: bigint }>;
  getTransfers(): Promise<unknown[]>;
}

interface RpcResponse<T> {
  result?: T;
  error?: { code: number; message: string };
}

export function createMoneroWalletClient(rpcUrl = config.moneroRpcUrl): MoneroWalletClient {
  async function rpcCall<T>(method: string, params?: unknown): Promise<T> {
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: '0', method, params }),
    });
    if (!res.ok) {
      throw new Error(`RPC HTTP ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as RpcResponse<T>;
    if (data.error) {
      throw new Error(`RPC error ${data.error.code}: ${data.error.message}`);
    }
    if (data.result === undefined) {
      throw new Error('RPC returned no result');
    }
    return data.result;
  }

  return {
    async createAddress(label: string): Promise<string> {
      const result = await rpcCall<{ address: string; address_index: number }>('create_address', { label });
      return result.address;
    },

    async transfer(address: string, amountPiconero: bigint): Promise<string> {
      const result = await rpcCall<{ tx_hash: string; amount: number; fee: number }>('transfer', {
        destinations: [{ amount: amountPiconero.toString(), address }],
        priority: 2, // normal
        get_tx_metadata: false,
      });
      return result.tx_hash;
    },

    async getBalance(): Promise<{ unlocked: bigint; total: bigint }> {
      const result = await rpcCall<{ unlocked_balance: number; balance: number }>('get_balance', { account_index: 0 });
      return {
        unlocked: BigInt(result.unlocked_balance),
        total: BigInt(result.balance),
      };
    },

    async getTransfers(): Promise<unknown[]> {
      const result = await rpcCall<{ in?: unknown[] }>('get_transfers', { in: true, out: true, pending: true, pool: true });
      return result.in ?? [];
    },
  };
}

export function formatXmr(piconero: bigint): string {
  return `${piconeroToXmr(piconero).toFixed(12)} XMR`;
}
