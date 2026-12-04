#!/usr/bin/env bash
# Compila la app web (../web) y la copia a node/public para que server.js la sirva.
set -euo pipefail
cd "$(dirname "$0")/.."
(cd ../web && npm install --no-audit --no-fund && npm run build)
rm -rf public
mkdir -p public
SRC=../dist/public_html
for f in "$SRC"/* "$SRC"/.[!.]*; do
  [ -e "$f" ] || continue
  case "$(basename "$f")" in api|storage|instalar.php|.htaccess) continue ;; esac
  cp -R "$f" public/
done
echo "Listo: node/public"
