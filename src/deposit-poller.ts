import { config } from './config.js';
import { adjustBalance, recordTransaction, updateTransactionStatus } from './db.js';
import type Database from 'better-sqlite3';
import type { MoneroWalletClient } from './wallet.js';

export interface DepositPoller {
  start(): void;
  stop(): void;
}

export function createDepositPoller(db: Database.Database, wallet: MoneroWalletClient): DepositPoller {
  let timer: NodeJS.Timeout | null = null;

  async function scan() {
    try {
      const transfers = await wallet.getTransfers();
      for (const raw of transfers) {
        const tx = raw as {
          txid: string;
          amount: number;
          address: string;
          confirmations: number;
          type: string;
        };
        if (tx.type !== 'in') continue;

        // Find user by deposit address.
        const user = db
          .prepare('SELECT * FROM users WHERE deposit_address = @address')
          .get({ address: tx.address }) as { npub: string } | undefined;
        if (!user) continue;

        const amountPiconero = BigInt(tx.amount);
        const existing = db
          .prepare('SELECT id, status FROM transactions WHERE tx_hash = @txHash')
          .get({ txHash: tx.txid }) as { id: number; status: string } | undefined;

        if (!existing) {
          recordTransaction(db, {
            type: 'deposit',
            fromNpub: null,
            toNpub: user.npub,
            amountPiconero,
            txHash: tx.txid,
            confirmations: tx.confirmations,
            status: tx.confirmations >= config.confirmationsRequired ? 'confirmed' : 'pending',
          });
          if (tx.confirmations >= config.confirmationsRequired) {
            adjustBalance(db, user.npub, amountPiconero);
          }
        } else if (existing.status === 'pending') {
          updateTransactionStatus(db, existing.id, tx.confirmations >= config.confirmationsRequired ? 'confirmed' : 'pending', tx.confirmations);
          if (tx.confirmations >= config.confirmationsRequired) {
            adjustBalance(db, user.npub, amountPiconero);
          }
        }
      }
    } catch (err) {
      console.error('[deposit-poller] scan error:', err);
    }
  }

  return {
    start() {
      if (timer) return;
      scan();
      timer = setInterval(scan, 60_000);
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}
