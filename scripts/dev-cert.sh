#!/bin/sh
# Telefonda HTTPS ile test için kendinden imzalı sertifika (apps/web/.cert/, git'e girmez).
# Kullanım: sh scripts/dev-cert.sh 192.168.1.73
# iOS yalnız serverAuth EKU'su olan, CA olmayan, en çok 825 gün geçerli sertifikada "yine de git"e izin verir.
set -e
IP="${1:-127.0.0.1}"
DIR="$(dirname "$0")/../apps/web/.cert"
mkdir -p "$DIR"
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj "/CN=King dev" \
  -addext "subjectAltName=IP:$IP,IP:127.0.0.1,DNS:localhost" \
  -addext "basicConstraints=critical,CA:FALSE" \
  -addext "keyUsage=critical,digitalSignature,keyEncipherment" \
  -addext "extendedKeyUsage=serverAuth" \
  -keyout "$DIR/key.pem" -out "$DIR/cert.pem"
echo "Sertifika: $DIR (IP $IP)"
