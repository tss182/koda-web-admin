#!/bin/sh
set -e

: "${PORT:=8080}"
: "${API_UPSTREAM_URL:=https://api.kodahq.cloud}"
RESOLVED_API_BASE_URL="${VITE_API_BASE_URL:-${API_BASE_URL:-/api}}"

export PORT API_UPSTREAM_URL

# Generate runtime env.js for the SPA
cat <<EOF > /usr/share/nginx/html/env.js
window.__ENV__ = {
  API_BASE_URL: "${RESOLVED_API_BASE_URL}"
};
EOF

# Render nginx config with explicit envsubst variables
envsubst '${PORT} ${API_UPSTREAM_URL}' < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf

exec nginx -g 'daemon off;'
