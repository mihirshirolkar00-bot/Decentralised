# 🔐 FreelanceChain — Decentralised Freelancer Escrow & Reputation System

[![CI](https://github.com/mihirshirolkar00-bot/Decentralised/actions/workflows/ci.yml/badge.svg)](https://github.com/mihirshirolkar00-bot/Decentralised/actions/workflows/ci.yml)
[![Vercel](https://img.shields.io/badge/deployed-Vercel-black?logo=vercel)](https://freelancechain.vercel.app)
[![Stellar Testnet](https://img.shields.io/badge/network-Stellar%20Testnet-blue)](https://stellar.org)

> Trustless escrow payments · On-chain reputation · Community dispute resolution — built on Soroban smart contracts.

**Live Demo:** [https://freelancechain.vercel.app](https://freelancechain.vercel.app) _(replace with your URL)_

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (React)                      │
│          Freighter Wallet ──► Soroban RPC ──► Contracts      │
└──────────────────────────────┬──────────────────────────────┘
                               │
          ┌────────────────────▼────────────────────┐
          │           Escrow Contract                │
          │  create_job / accept_job / submit_work   │
          │  approve_work / reject_work / timeout    │
          └──────┬──────────────────────┬────────────┘
                 │ inter-contract call  │ inter-contract call
        ┌────────▼────────┐    ┌────────▼────────┐
        │  Reputation     │    │  Dispute         │
        │  Contract       │    │  Contract        │
        │  record_        │    │  open_dispute    │
        │  completion     │    │  vote / resolve  │
        └─────────────────┘    └────────┬─────────┘
                                        │ token transfer (staking)
                               ┌────────▼─────────┐
                               │  FLT Token        │
                               │  Contract         │
                               └──────────────────┘
```

### Inter-Contract Call Flow

1. Client calls `approve_work` on **Escrow** → Escrow calls `record_completion` on **Reputation**.
2. Client calls `reject_work` on **Escrow** → Escrow calls `open_dispute` on **Dispute**.
3. Voters call `vote` on **Dispute** → Dispute transfers FLT from voter via **Token**.
4. Anyone calls `finalise_dispute` on **Escrow** → Escrow reads outcome from **Dispute**, distributes funds, updates **Reputation**.

---

## Tech Stack

| Layer      | Technology                              |
|------------|-----------------------------------------|
| Blockchain | Soroban (Rust), Stellar Testnet         |
| Frontend   | React 18, TypeScript, Tailwind CSS      |
| Wallet     | Freighter Browser Extension             |
| Build      | Vite                                    |
| CI/CD      | GitHub Actions → Vercel                 |

---

## Project Structure

```
monorepo/
├── contracts/
│   ├── escrow/          # Core escrow logic
│   ├── reputation/      # On-chain reputation tracking
│   ├── dispute/         # Token-staked dispute voting
│   └── token/           # FLT fungible token
├── frontend/
│   ├── src/
│   │   ├── components/  # Navbar, Toast, StarRating, StatusBadge
│   │   ├── hooks/       # useWallet (Freighter)
│   │   ├── lib/         # stellar.ts, contracts.ts
│   │   └── pages/       # Dashboard, CreateJob, Jobs, Reputation, Disputes
│   └── ...
├── scripts/
│   ├── deploy.sh        # Deploy all contracts to testnet
│   └── fund-testnet.sh  # Friendbot funding helper
└── .github/workflows/
    └── ci.yml           # Test → Build → Deploy pipeline
```

---

## Setup Instructions

### Prerequisites

- [Rust](https://rustup.rs/) + `wasm32-unknown-unknown` target
- [Stellar CLI](https://developers.stellar.org/docs/tools/developer-tools/cli/install-cli)
- [Node.js 20+](https://nodejs.org/)
- [Freighter Wallet](https://freighter.app/) browser extension

```bash
# Install Rust WASM target
rustup target add wasm32-unknown-unknown

# Install Stellar CLI
cargo install --locked stellar-cli --features opt
```

### Local Development

```bash
# 1. Clone the repo
git clone https://github.com/mihirshirolkar00-bot/Decentralised
cd freelancechain

# 2. Run contract tests
cargo test -p flt-token -p reputation -p dispute -p escrow --features testutils
cd frontend && npm install

# 4. Copy env file
cp .env.example .env   # fill in contract addresses after deployment

# 5. Start dev server
npm run dev
```

---

## Deployment — Stellar Testnet

### 1. Fund your deployer account

```bash
bash scripts/fund-testnet.sh YOUR_PUBLIC_KEY
```

### 2. Deploy all contracts

```bash
export DEPLOYER_SECRET=S...YOUR_SECRET_KEY...
bash scripts/deploy.sh
```

The script will output all contract addresses. Copy them into `frontend/.env`.

### 3. Deploy frontend to Vercel

```bash
cd frontend
npm run build
# Push to main branch — GitHub Actions auto-deploys via Vercel
```

---

## Contract Addresses (Testnet)

| Contract   | Address                                              |
|------------|------------------------------------------------------|
| Escrow     | `REPLACE_AFTER_DEPLOY`                               |
| Reputation | `REPLACE_AFTER_DEPLOY`                               |
| Dispute    | `REPLACE_AFTER_DEPLOY`                               |
| FLT Token  | `REPLACE_AFTER_DEPLOY`                               |

**Deployment Transaction Hash:** `REPLACE_AFTER_DEPLOY`

---

## Token

**FLT (Freelancer Token)**
- Used for dispute voting (staking) and platform fees.
- Initial supply: 1,000,000,000 base units.
- Token Address: `REPLACE_AFTER_DEPLOY`

---

## Screenshots

### Mobile Responsive UI

![Dashboard](screenshot/ui1.PNG)

![Jobs Page](screenshot/ui2.PNG)

![Disputes Page](screenshot/ui3.PNG)

![Reputation Page](screenshot/ui4.PNG)

![Create Job](screenshot/ui5.PNG)

### CI/CD Pipeline

> _Add screenshot after first successful GitHub Actions run_

---

## CI/CD Pipeline

GitHub Actions runs on every push to `main`:

1. **Contract Tests** — `cargo test -p flt-token -p reputation -p dispute -p escrow --features testutils`
2. **Clippy Lint** — `cargo clippy -- -D warnings`
3. **Frontend Build** — `npm run build`
4. **Deploy to Vercel** — auto-deploys on `main` branch

Configure these GitHub Secrets:
- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `VITE_ESCROW_CONTRACT`
- `VITE_REPUTATION_CONTRACT`
- `VITE_DISPUTE_CONTRACT`
- `VITE_TOKEN_CONTRACT`

---

## Core Features

- **Escrow** — Funds locked on-chain; released on approval or dispute resolution.
- **Reputation** — Immutable on-chain ratings updated after every job.
- **Dispute Resolution** — Token-staked community voting; majority wins.
- **FLT Token** — Native platform token for staking and fees.
- **Timeout Logic** — Auto-release after 7 days if client is unresponsive.
- **Inter-Contract Calls** — Escrow ↔ Reputation ↔ Dispute ↔ Token.
- **Mobile Responsive** — Full Tailwind CSS responsive layout with bottom nav.

---

## License

MIT
