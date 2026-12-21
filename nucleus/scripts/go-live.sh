#!/usr/bin/env bash
# Point The Nucleus at deployed AfroKoin/GodKoin on test (sepolia) or live (mainnet) Base.
# Usage: scripts/go-live.sh sepolia|mainnet AFK_ADDRESS GDK_ADDRESS PAY_TO [CHECKOUT_ADDRESS] [TREASURY_ADDRESSES]
# Checks every contract address has code on that network before changing anything, then deploys.
# To undo: cp wrangler.toml.before-switch.bak wrangler.toml && npx wrangler deploy
set -euo pipefail
cd "$(dirname "$0")/.."
NET=${1:?sepolia or mainnet}; shift
case "$NET" in
  sepolia) RPC=https://sepolia.base.org; CAIP=eip155:84532; CID=84532; NAME="Base Sepolia" ;;
  mainnet) RPC=https://mainnet.base.org; CAIP=eip155:8453; CID=8453; NAME="Base mainnet" ;;
  *) echo "First argument must be sepolia or mainnet"; exit 1 ;;
esac
AFK=${1:?AFK address}; GDK=${2:?GDK address}; PAYTO=${3:?pay-to wallet}; CHK=${4:-}; TREAS=${5:-$PAYTO}
isaddr() { [[ "$1" =~ ^0x[0-9a-fA-F]{40}$ ]] || { echo "Not an address: $1"; exit 1; }; }
hascode() {
  local c; c=$(curl -s -X POST $RPC -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"eth_getCode\",\"params\":[\"$1\",\"latest\"]}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["result"])')
  [ "${#c}" -gt 2 ] || { echo "$2 ($1) has no contract code on $NAME. Stopping; nothing changed."; exit 1; }
}
for a in "$AFK" "$GDK" "$PAYTO"; do isaddr "$a"; done
hascode "$AFK" AFK; hascode "$GDK" GDK
if [ -n "$CHK" ]; then isaddr "$CHK"; hascode "$CHK" NucleusCheckout; fi
IFS=',' read -ra TS <<< "$TREAS"; for t in "${TS[@]}"; do isaddr "$t"; done
cp wrangler.toml wrangler.toml.before-switch.bak
python3 - "$AFK" "$GDK" "$PAYTO" "$CHK" "$TREAS" "$CAIP" "$CID" "$RPC" <<'EOF'
import re,sys
afk,gdk,payto,chk,treas,caip,cid,rpc=sys.argv[1:]
s=open('wrangler.toml').read()
def setv(k,v):
    global s; s=re.sub(r'(?m)^%s = "[^"]*"'%k, '%s = "%s"'%(k,v), s, count=1)
setv('NETWORK',caip); setv('CHAIN_ID',cid); setv('BASE_RPC_URL',rpc)
setv('AFK_ADDRESS',afk); setv('GDK_ADDRESS',gdk); setv('X402_PAY_TO',payto); setv('TREASURY_ADDRESSES',treas)
if chk: setv('NUCLEUS_CHECKOUT',chk)
open('wrangler.toml','w').write(s)
EOF
if [ "${DRY_RUN:-}" = 1 ]; then echo "Dry run: wrangler.toml updated, not deployed."; diff wrangler.toml.before-switch.bak wrangler.toml || true; mv wrangler.toml.before-switch.bak wrangler.toml; exit 0; fi
npx wrangler deploy
echo "Switched to $NAME. Health: $(curl -s https://nucleus.afroledger.org/api/health)"
