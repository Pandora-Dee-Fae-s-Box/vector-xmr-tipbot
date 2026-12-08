import Database from 'better-sqlite3';
import { config } from './config.js';

export interface User {
  npub: string;
  balancePiconero: bigint;
  depositAddress: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Transaction {
  id: number;
  type: 'deposit' | 'tip' | 'withdraw' | 'fee';
  fromNpub: string | null;
  toNpub: string | null;
  amountPiconero: bigint;
  txHash: string | null;
  confirmations: number;
  status: 'pending' | 'confirmed' | 'failed';
  createdAt: number;
  updatedAt: number;
}

export function openDb(path = config.databasePath): Database.Database {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      npub TEXT PRIMARY KEY,
      balance_piconero INTEGER NOT NULL DEFAULT 0,
      deposit_address TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('deposit', 'tip', 'withdraw', 'fee')),
      from_npub TEXT,
      to_npub TEXT,
      amount_piconero INTEGER NOT NULL,
      tx_hash TEXT,
      confirmations INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'failed')),
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_from ON transactions(from_npub);
    CREATE INDEX IF NOT EXISTS idx_transactions_to ON transactions(to_npub);
    CREATE INDEX IF NOT EXISTS idx_transactions_tx_hash ON transactions(tx_hash);
  `);
  return db;
}

export function getOrCreateUser(db: Database.Database, npub: string): User {
  const insert = db.prepare(`
    INSERT INTO users (npub) VALUES (@npub)
    ON CONFLICT(npub) DO UPDATE SET updated_at = unixepoch()
    RETURNING *
  `);
  const row = insert.get({ npub }) as Record<string, unknown>;
  return rowToUser(row);
}

export function getUser(db: Database.Database, npub: string): User | undefined {
  const stmt = db.prepare('SELECT * FROM users WHERE npub = @npub');
  const row = stmt.get({ npub }) as Record<string, unknown> | undefined;
  return row ? rowToUser(row) : undefined;
}

export function setDepositAddress(db: Database.Database, npub: string, address: string): void {
  const stmt = db.prepare(`
    UPDATE users SET deposit_address = @address, updated_at = unixepoch()
    WHERE npub = @npub
  `);
  stmt.run({ npub, address });
}

export function adjustBalance(db: Database.Database, npub: string, deltaPiconero: bigint): void {
  const stmt = db.prepare(`
    UPDATE users SET balance_piconero = balance_piconero + @delta, updated_at = unixepoch()
    WHERE npub = @npub
  `);
  stmt.run({ npub, delta: deltaPiconero.toString() });
}

export function recordTransaction(
  db: Database.Database,
  tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
): number {
  const stmt = db.prepare(`
    INSERT INTO transactions (type, from_npub, to_npub, amount_piconero, tx_hash, confirmations, status)
    VALUES (@type, @fromNpub, @toNpub, @amountPiconero, @txHash, @confirmations, @status)
    RETURNING id
  `);
  const row = stmt.get({
    type: tx.type,
    fromNpub: tx.fromNpub,
    toNpub: tx.toNpub,
    amountPiconero: tx.amountPiconero.toString(),
    txHash: tx.txHash,
    confirmations: tx.confirmations,
    status: tx.status,
  }) as { id: number };
  return row.id;
}

export function updateTransactionStatus(
  db: Database.Database,
  id: number,
  status: Transaction['status'],
  confirmations: number
): void {
  const stmt = db.prepare(`
    UPDATE transactions SET status = @status, confirmations = @confirmations, updated_at = unixepoch()
    WHERE id = @id
  `);
  stmt.run({ id, status, confirmations });
}

function rowToUser(row: Record<string, unknown>): User {
  return {
    npub: String(row.npub),
    balancePiconero: BigInt(row.balance_piconero as string | number),
    depositAddress: row.deposit_address ? String(row.deposit_address) : null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}
