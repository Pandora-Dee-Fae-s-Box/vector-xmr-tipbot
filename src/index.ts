import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from './config.js';
import { createMoneroWalletClient } from './wallet.js';
import { openDb } from './db.js';
import { createVectorAdapter, startBot } from './vector/index.js';
import { createDepositPoller } from './deposit-poller.js';
import { createWithdrawalPoller } from './withdrawal-poller.js';

function main(): void {
  mkdirSync(dirname(config.databasePath), { recursive: true });

  const db = openDb();
  const wallet = createMoneroWalletClient();
  const adapter = createVectorAdapter();

  console.log(`[vector-xmr-tipbot] starting on ${config.moneroNetwork}`);
  console.log(`[vector-xmr-tipbot] RPC: ${config.moneroRpcUrl}`);
  console.log(`[vector-xmr-tipbot] DB: ${config.databasePath}`);

  startBot(db, wallet, adapter);
  const poller = createDepositPoller(db, wallet);
  poller.start();
  const withdrawalPoller = createWithdrawalPoller(db, wallet);
  withdrawalPoller.start();

  process.on('SIGINT', () => {
    poller.stop();
    withdrawalPoller.stop();
    process.exit(0);
  });
}

main();
