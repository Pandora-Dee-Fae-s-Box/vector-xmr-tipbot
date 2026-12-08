import { config } from './config.js';
import { updateTransactionStatus } from './db.js';
import type Database from 'better-sqlite3';
import type { MoneroWalletClient } from './wallet.js';

export interface WithdrawalPoller {
  start(): void;
  stop(): void;
}

export function createWithdrawalPoller(db: Database.Database, wallet: MoneroWalletClient): WithdrawalPoller {
  let timer: NodeJS.Timeout | null = null;

  async function scan() {
    try {
      const pending = db
        .prepare("SELECT * FROM transactions WHERE type = 'withdraw' AND status = 'pending'")
        .all() as Array<{
          id: number;
          tx_hash: string;
          amount_piconero: string | number;
        }>;

      for (const row of pending) {
        const transfers = await wallet.getTransfers();
        const match = (transfers as Array<{ txid: string; confirmations: number }>).find((t) => t.txid === row.tx_hash);
        if (match && match.confirmations >= config.confirmationsRequired) {
          updateTransactionStatus(db, row.id, 'confirmed', match.confirmations);
        }
      }
    } catch (err) {
      console.error('[withdrawal-poller] scan error:', err);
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
