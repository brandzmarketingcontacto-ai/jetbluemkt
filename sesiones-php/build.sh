#!/usr/bin/env bash
# Genera dist/public_html: lo que se sube tal cual a public_html en Hostinger.
set -euo pipefail
cd "$(dirname "$0")"
(cd web && npm run build)
OUT=dist/public_html
mkdir -p "$OUT/api/lib" "$OUT/storage"
cp api/index.php api/config.sample.php "$OUT/api/"
cp api/lib/*.php "$OUT/api/lib/"
cp hosting/.htaccess "$OUT/.htaccess"
cp hosting/api.htaccess "$OUT/api/.htaccess"
cp hosting/instalar.php "$OUT/instalar.php"
printf 'Require all denied\n' > "$OUT/storage/.htaccess"
printf 'Require all denied\n' > "$OUT/api/lib/.htaccess"
if [ -f api/config.php ]; then cp api/config.php "$OUT/api/config.php"; fi
echo "Listo: $OUT"
