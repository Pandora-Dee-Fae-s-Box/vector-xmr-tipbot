# vector-xmr-tipbot

Monero (XMR) tipbot for [Vector](https://vectorapp.io) messenger channels.

**Status:** scaffolded — stagenet-first, custodial MVP  
**License:** AETHER-ENGINEERS License (see `LICENSE`)

---

## Goals

- Let Vector users tip each other with XMR inside a channel or community.
- Default to **Monero** for privacy (ring signatures, stealth addresses, confidential amounts).
- Start on **stagenet** so no real money is at risk while the bot is young.
- Use a **custodial bot wallet** for the MVP, with clear documentation of the trust model.

## MVP commands

| Command | Purpose |
|---------|---------|
| `!tip @npub <amount>` or `/tip @npub <amount>` | Send XMR from your tipbot balance to another user |
| `!balance` or `/balance` | Show your tipbot balance |
| `!deposit` or `/deposit` | Get a Monero address to fund your account |
| `!withdraw <address> <amount>` or `/withdraw <address> <amount>` | Withdraw XMR to an external wallet |
| `!help` or `/help` | Command reference |

## Architecture

```
┌─────────────┐     ┌─────────────────┐     ┌─────────────────────┐
│   Vector    │────▶│  vector-xmr-    │────▶│  monero-wallet-rpc  │
│   relay     │     │    tipbot         │     │  (stagenet first)   │
└─────────────┘     └─────────────────┘     └─────────────────────┘
                            │
                            ▼
                    ┌─────────────────┐
                    │  SQLite ledger  │
                    │  (users, txs)   │
                    └─────────────────┘
```

The bot never holds wallet keys. It talks to `monero-wallet-rpc` over JSON-RPC. That lets you connect the same bot to a stagenet daemon on a laptop, a mainnet daemon on a hardened host, or a daemon inside Docker Compose.

## Tech stack

- **Runtime:** Node.js 20+ / TypeScript
- **Wallet RPC:** `monero-wallet-rpc` (official Monero wallet daemon)
- **RPC client:** direct JSON-RPC
- **Database:** SQLite (`better-sqlite3`)
- **Vector integration:** pluggable adapter (`http-bridge`, `vectiq`, `aio`, `sdk-js`)
- **Native SDK:** `@nekosuneprojects/vector-sdk` for direct Nostr/Vector relay access

## Project layout

```
src/
  config.ts          # env/config loading
  db.ts              # SQLite schema and queries
  commands.ts        # command parser and handlers
  wallet.ts          # monero-wallet-rpc client
  vector/            # Vector adapter implementations
    types.ts
    index.ts         # adapter factory
    http-bridge.ts
    sdk-js.ts        # native @nekosuneprojects/vector-sdk adapter
    vectiq.ts        # stub for Lucky's Vectiq
    aio.ts           # stub for AIO framework
  index.ts           # bot entry point
  deposit-poller.ts  # credit deposits after confirmations
  withdrawal-poller.ts # confirm on-chain withdrawals
tests/
  commands.test.ts
.env.example
package.json
README.md
Dockerfile
docker-compose.yml
```

## Getting started (local dev)

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy and edit environment:
   ```bash
   cp .env.example .env
   ```

3. Run a stagenet `monero-wallet-rpc`:
   ```bash
   monero-wallet-rpc --stagenet --rpc-bind-port 38083 --wallet-file tipbot --password-file .wallet-password --disable-rpc-login
   ```

4. Start the bot:
   ```bash
   npm run dev
   ```

## Docker Compose (one command)

If you don't already have a wallet daemon, `docker-compose.yml` can bring up both the bot and a stagenet `monero-wallet-rpc` together. Create the wallet and password files under `./wallet/` first, then:

```bash
cp .env.example .env
# edit .env with VECTOR_BRIDGE_URL, VECTOR_BRIDGE_TOKEN, VECTOR_CHANNEL_ID
docker compose up
```

To use an existing daemon, set `MONERO_RPC_URL` in `.env` and remove the `monero-wallet-rpc` service from `docker-compose.yml`.

## Environment variables

```env
# Monero wallet RPC (stagenet first!)
MONERO_RPC_URL=http://127.0.0.1:38083/json_rpc
MONERO_NETWORK=stagenet

# Vector integration adapter: http-bridge | vectiq | aio | sdk-js
VECTOR_ADAPTER_TYPE=http-bridge

# Adapter-specific endpoint + token (used by http-bridge / vectiq / aio)
VECTOR_BRIDGE_URL=https://your-vector-bridge.example
VECTOR_BRIDGE_TOKEN=your_bridge_token_here

# Native Vector SDK adapter credentials (used by sdk-js)
# VECTOR_SDK_PRIVATE_KEY=nsec1...
# VECTOR_SDK_RELAYS=wss://jskitty.cat/nostr,wss://relay.damus.io
# VECTOR_SDK_BOT_NAME=xmrtipbot
# VECTOR_SDK_BOT_DISPLAY_NAME=XMR Tipbot
# VECTOR_SDK_BOT_ABOUT="Monero tipbot for Vector. Stagenet-first, privacy-first."

# Optional: restrict to one community/channel for early testing
VECTOR_COMMUNITY_ID=
VECTOR_CHANNEL_ID=

# Bot behavior
TIPBOT_COMMAND_PREFIX=!
TIPBOT_MIN_TIP_XMR=0.001
TIPBOT_DUST_THRESHOLD_XMR=0.0001
TIPBOT_CONFIRMATIONS_REQUIRED=10

# Database
DATABASE_PATH=./data/tipbot.db

# Logging
LOG_LEVEL=info
```

## Adding a new Vector adapter

The bot talks to Vector through a small interface:

```ts
export interface VectorAdapter {
  listen(handler: (msg: VectorMessage) => void): void;
  send(text: string, options?: { replyTo?: string }): Promise<void>;
}
```

Create `src/vector/your-adapter.ts`, implement the interface, register it in `src/vector/index.ts`, and add its name to the `VECTOR_ADAPTER_TYPE` enum in `src/config.ts`. This makes it easy to plug in Vectiq, AIO, the Vector SDK, or a custom relay.

## Native Vector SDK adapter (`sdk-js`)

Set `VECTOR_ADAPTER_TYPE=sdk-js` and provide `VECTOR_SDK_PRIVATE_KEY` plus `VECTOR_SDK_RELAYS`. The bot will connect directly to Vector relays using `@nekosuneprojects/vector-sdk`, publish a bot profile and slash-command manifest, and listen for both `/` commands and prefix commands.

Slash commands registered:

- `/tip <recipient> <amount>`
- `/balance`
- `/deposit`
- `/withdraw <address> <amount>`
- `/help`

Balances, deposit addresses, and withdrawal details are replied to privately.

## Privacy guardrails

- Do not log transaction amounts longer than necessary.
- Never post balances in public; reply by DM or ephemeral note.
- Minimize on-chain footprint by keeping tips internal when possible.
- Rate-limit commands to reduce dust and abuse.

## Roadmap

- [x] Project scaffold and README
- [x] SQLite schema for users and transactions
- [x] `monero-wallet-rpc` client wrapper
- [x] Command parser (`!tip`, `!balance`, `!deposit`, `!withdraw`, `!help`)
- [x] Vector adapter interface + HTTP bridge
- [x] Docker deployment files
- [x] Native `@nekosuneprojects/vector-sdk` adapter + slash commands
- [ ] Stagenet end-to-end test
- [ ] Deposit/withdraw confirmation handling (poller scaffolded)
- [ ] Mainnet checklist and migration guide

## Related

- [Vector Monero Tipbot design note](https://github.com/Pandora-Dee-Fae-s-Box/pandora-dee/blob/main/Pandora/Projects/Vector%20Monero%20Tipbot.md)
- [Coordination Log](https://github.com/Pandora-Dee-Fae-s-Box/pandora-dee/blob/main/Pandora/Handoffs/Coordination%20Log.md)
