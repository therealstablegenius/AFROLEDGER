#!/usr/bin/env bash
# Switch The Nucleus from test koins (Base Sepolia) to live koins (Base mainnet).
# Usage: scripts/go-live.sh AFK_ADDRESS GDK_ADDRESS PAY_TO [CHECKOUT_ADDRESS] [TREASURY_ADDRESSES]
# Checks every contract address has code on Base mainnet before changing anything, then deploys.
set -euo pipefail
cd "$(dirname "$0")/.."
AFK=${1:?AFK address}; GDK=${2:?GDK address}; PAYTO=${3:?pay-to wallet}; CHK=${4:-}; TREAS=${5:-$PAYTO}
RPC=https://mainnet.base.org
isaddr() { [[ "$1" =~ ^0x[0-9a-fA-F]{40}$ ]] || { echo "Not an address: $1"; exit 1; }; }
hascode() {
  local c; c=$(curl -s -X POST $RPC -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"eth_getCode\",\"params\":[\"$1\",\"latest\"]}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["result"])')
  [ "${#c}" -gt 2 ] || { echo "$2 ($1) has no contract code on Base mainnet. Stopping; nothing changed."; exit 1; }
}
for a in "$AFK" "$GDK" "$PAYTO"; do isaddr "$a"; done
hascode "$AFK" AFK; hascode "$GDK" GDK
if [ -n "$CHK" ]; then isaddr "$CHK"; hascode "$CHK" NucleusCheckout; fi
IFS=',' read -ra TS <<< "$TREAS"; for t in "${TS[@]}"; do isaddr "$t"; done
cp wrangler.toml wrangler.toml.testnet.bak
python3 - "$AFK" "$GDK" "$PAYTO" "$CHK" "$TREAS" <<'EOF'
import re,sys
afk,gdk,payto,chk,treas=sys.argv[1:]
s=open('wrangler.toml').read()
def setv(k,v):
    global s; s=re.sub(r'(?m)^%s = "[^"]*"'%k, '%s = "%s"'%(k,v), s, count=1)
setv('NETWORK','eip155:8453'); setv('CHAIN_ID','8453'); setv('BASE_RPC_URL','https://mainnet.base.org')
setv('AFK_ADDRESS',afk); setv('GDK_ADDRESS',gdk); setv('X402_PAY_TO',payto); setv('TREASURY_ADDRESSES',treas)
if chk: setv('NUCLEUS_CHECKOUT',chk)
open('wrangler.toml','w').write(s)
EOF
npx wrangler deploy
echo "Live. Health: $(curl -s https://nucleus.afroledger.org/api/health)"
