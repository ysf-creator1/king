#!/bin/sh
# Oyun sunucusunu derler, Oracle sunucusuna gönderir ve yeniden başlatır.
#   sh deploy/yayinla.sh            süren çevrimiçi oyun varsa durur (yeniden başlatma odaları kapatır)
#   ZORLA=1 sh deploy/yayinla.sh    beklemeden yayınlar
# SSH: ~/.ssh/config içindeki "oracle" adı (başkası için SUNUCU=kullanici@adres).
set -eu
cd "$(dirname "$0")/.."
SUNUCU="${SUNUCU:-oracle}"
ADRES=https://oyunhane.gulyabanikoyu.duckdns.org

durum=$(ssh "$SUNUCU" 'curl -fsS http://127.0.0.1:8792/status 2>/dev/null || true')
echo "Şu anki durum: ${durum:-çalışmıyor}"
case "$durum" in
  *'"playing":0'* | "") ;;
  *)
    if [ "${ZORLA:-0}" != 1 ]; then
      echo "Süren oyun var; yayın yapılmadı. Yine de yayınlamak için: ZORLA=1 sh deploy/yayinla.sh" >&2
      exit 1
    fi
    ;;
esac

rm -rf apps/server/dist
npm run build -w @king/server
# Önceki sürüm /opt/oyunhane.onceki'de kalır (geri dönüş: deploy/README.md).
ssh "$SUNUCU" 'sudo rm -rf /opt/oyunhane.onceki && sudo cp -a /opt/oyunhane /opt/oyunhane.onceki'
rsync -rlt --delete --rsync-path='sudo rsync' --chmod=D755,F644 apps/server/dist/ "$SUNUCU:/opt/oyunhane/"
ssh "$SUNUCU" 'sudo systemctl restart oyunhane'

for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS "$ADRES/health"; then
    echo " — yayında: $ADRES"
    exit 0
  fi
  sleep 2
done
echo "$ADRES/health yanıt vermedi; günlük: ssh $SUNUCU journalctl -u oyunhane -n 50" >&2
exit 1
