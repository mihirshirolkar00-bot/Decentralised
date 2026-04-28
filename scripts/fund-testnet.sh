#!/usr/bin/env bash
# Fund a testnet account using Friendbot
# Usage: bash scripts/fund-testnet.sh <PUBLIC_KEY>

set -euo pipefail

PUBLIC_KEY="${1:-}"
if [[ -z "$PUBLIC_KEY" ]]; then
  echo "Usage: $0 <PUBLIC_KEY>"
  exit 1
fi

echo "💸 Funding $PUBLIC_KEY via Friendbot…"
curl -s "https://friendbot.stellar.org?addr=${PUBLIC_KEY}" | python3 -m json.tool
echo ""
echo "✅ Done! Check balance at https://stellar.expert/explorer/testnet/account/${PUBLIC_KEY}"
