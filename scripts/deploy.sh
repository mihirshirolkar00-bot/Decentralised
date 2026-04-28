#!/usr/bin/env bash
# deploy.sh — Deploy all Soroban contracts to Stellar Testnet
# Prerequisites: stellar CLI installed, DEPLOYER_SECRET set in environment.
#
# Usage:
#   export DEPLOYER_SECRET=S...
#   bash scripts/deploy.sh

set -euo pipefail

NETWORK="testnet"
RPC_URL="https://soroban-testnet.stellar.org"
NETWORK_PASSPHRASE="Test SDF Network ; September 2015"

echo "🔨 Building contracts (release WASM)…"
cargo build --release --target wasm32-unknown-unknown

echo ""
echo "📦 Optimising WASMs…"
for contract in token reputation dispute escrow; do
  stellar contract optimize \
    --wasm "target/wasm32-unknown-unknown/release/${contract}.wasm" \
    --wasm-out "target/wasm32-unknown-unknown/release/${contract}.optimized.wasm" \
    2>/dev/null || true
done

# ── Helper: deploy one contract ─────────────────────────────────────────────
deploy_contract() {
  local name=$1
  local wasm="target/wasm32-unknown-unknown/release/${name}.wasm"

  echo ""
  echo "🚀 Deploying ${name}…"
  local address
  address=$(stellar contract deploy \
    --wasm "$wasm" \
    --source "$DEPLOYER_SECRET" \
    --network "$NETWORK" \
    --rpc-url "$RPC_URL" \
    --network-passphrase "$NETWORK_PASSPHRASE")

  echo "   ✅ ${name}: ${address}"
  echo "$address"
}

# ── Deploy in dependency order ───────────────────────────────────────────────
TOKEN_ADDR=$(deploy_contract "flt_token")
REPUTATION_ADDR=$(deploy_contract "reputation")
DISPUTE_ADDR=$(deploy_contract "dispute")
ESCROW_ADDR=$(deploy_contract "escrow")

echo ""
echo "⚙️  Initialising contracts…"

DEPLOYER_PUB=$(stellar keys address "$DEPLOYER_SECRET" 2>/dev/null || echo "$DEPLOYER_SECRET")

# Initialise token
stellar contract invoke \
  --id "$TOKEN_ADDR" \
  --source "$DEPLOYER_SECRET" \
  --network "$NETWORK" \
  -- initialize \
  --admin "$DEPLOYER_PUB" \
  --supply 1000000000 \
  --name "Freelancer Token" \
  --symbol "FLT"

# Initialise reputation (authorised caller = escrow, set after escrow deploy)
stellar contract invoke \
  --id "$REPUTATION_ADDR" \
  --source "$DEPLOYER_SECRET" \
  --network "$NETWORK" \
  -- set_authorised_caller \
  --caller "$ESCROW_ADDR"

# Initialise dispute
stellar contract invoke \
  --id "$DISPUTE_ADDR" \
  --source "$DEPLOYER_SECRET" \
  --network "$NETWORK" \
  -- initialize \
  --token_contract "$TOKEN_ADDR" \
  --escrow_contract "$ESCROW_ADDR"

# Initialise escrow
stellar contract invoke \
  --id "$ESCROW_ADDR" \
  --source "$DEPLOYER_SECRET" \
  --network "$NETWORK" \
  -- initialize \
  --admin "$DEPLOYER_PUB" \
  --token_contract "$TOKEN_ADDR" \
  --reputation_contract "$REPUTATION_ADDR" \
  --dispute_contract "$DISPUTE_ADDR"

echo ""
echo "✅ All contracts deployed and initialised!"
echo ""
echo "Contract Addresses:"
echo "  Token:      $TOKEN_ADDR"
echo "  Reputation: $REPUTATION_ADDR"
echo "  Dispute:    $DISPUTE_ADDR"
echo "  Escrow:     $ESCROW_ADDR"
echo ""
echo "Add these to frontend/.env:"
echo "  VITE_TOKEN_CONTRACT=$TOKEN_ADDR"
echo "  VITE_REPUTATION_CONTRACT=$REPUTATION_ADDR"
echo "  VITE_DISPUTE_CONTRACT=$DISPUTE_ADDR"
echo "  VITE_ESCROW_CONTRACT=$ESCROW_ADDR"
