# Yayın: GitHub Pages (uygulama) + Oracle Cloud (çevrimiçi oyun sunucusu)

- **Uygulama:** https://ysf-creator1.github.io/king/ — her `main` gönderiminde `.github/workflows/pages.yml`.
  Çevrimiçi bölüm depo değişkeni `KING_SERVER_URL`'deki sunucuya bağlanır; verilmemişse "sunucu ayarlı değil" der.
  Çevrimdışı bölümler her durumda çalışır.
- **Oyun sunucusu:** `wss://oyunhane.gulyabanikoyu.duckdns.org/ws`. Caddy (otomatik HTTPS) bu adresi
  `127.0.0.1:8792`'deki `oyunhane` hizmetine aktarır. 17.12.2026'da kuruldu.

## Yeni sürüm yayınlama

```
sh deploy/yayinla.sh
```

Derler, `/opt/oyunhane`'ye kopyalar, hizmeti yeniden başlatır ve `/health`'i denetler. Oda durumu bellekte olduğu
için yeniden başlatma odaları kapatır: süren oyun varsa betik durur (`ZORLA=1` ile geçilir). Protokol değiştiyse
(`PROTOCOL_VERSION`) sunucuyu ve uygulamayı aynı anda yayınla; eski uygulama "yeni sürüm var" uyarısı görür.

Geri dönüş: `ssh oracle 'sudo rsync -a --delete /opt/oyunhane.onceki/ /opt/oyunhane/ && sudo systemctl restart oyunhane'`

## Dayı'nın defteri (oyuncu notları)

Uygulamadaki "Dayı'ya söyle" notları `POST /api/not` ile gelir (`apps/server/src/feedback.ts`), `/var/lib/oyunhane/defter/`
altında durur (not, ses, görüntü, masanın hâli). Liste: https://oyunhane.gulyabanikoyu.duckdns.org/api/defter
(anahtar: `sudo cat /var/lib/oyunhane/defter-anahtar.txt`; bağlantı `…/api/defter#k=ANAHTAR`). Anahtarı değiştirmek için dosyayı
silip servisi yeniden başlat. "Yapalım" denenleri okumak: `npm run defter`; bitince `npm run defter -- yapildi KİMLİK "cevap"`.

## Kullanım kayıtları ve rapor

Uygulama isimsiz kullanım olaylarını `POST /api/olay`'a gönderir (apps/web/src/usage/). Sunucu bunları
`/var/lib/oyunhane/olaylar/YYYY-MM-DD.jsonl` dosyalarına yazar (400 gün; yayın bu klasöre dokunmaz).
Canlı rapor: https://oyunhane.gulyabanikoyu.duckdns.org/api/rapor (anahtar: `sudo cat /var/lib/oyunhane/rapor-anahtar.txt`;
bağlantı `…/api/rapor#k=ANAHTAR`). Haftalık (cumartesi 10:00) ve aylık (ayın 1'i) PDF e-postası
`ysf-creator1/top-rallisi-rapor` gizli deposundaki `oyunhane.mjs` ile gider (GitHub Actions, gizli ayar `OYUNHANE_RAPOR_ANAHTAR`).

Durum: `ssh oracle curl -s http://127.0.0.1:8792/status` · Günlük: `ssh oracle journalctl -u oyunhane -n 50`

## Aynı makinedeki diğer oyunlar

Sunucuda Gulyabani, Misket Yarışı ve Vals da çalışır. `/etc/caddy/Caddyfile` ortaktır: **üstüne yazma**, yalnız
`deploy/Caddyfile`'daki bloğu ekle/değiştir; önce yedekle, sonra `caddy validate`, en son `systemctl reload caddy`.

## Sıfırdan kurma (yeni makine)

1. 80 ve 443 portları hem OCI güvenlik listesinde hem sunucudaki iptables'ta açık olmalı; alan adı sunucunun IP'sini göstermeli.
2. Node.js 24+ (`/usr/local/bin/node`) ve Caddy kurulu olmalı.
3. `sudo useradd --system --no-create-home --shell /usr/sbin/nologin oyunhane && sudo mkdir -p /opt/oyunhane`
4. `deploy/oyunhane.service` → `/etc/systemd/system/oyunhane.service`, sonra
   `sudo systemctl daemon-reload && sudo systemctl enable oyunhane`.
5. `deploy/Caddyfile` bloğunu `/etc/caddy/Caddyfile`'a ekle (yukarıdaki nota göre).
6. `sh deploy/yayinla.sh`, ardından `gh variable set KING_SERVER_URL --body wss://<alan-adı>/ws`.

Elle denemek için: `npm run build -w @king/server && PORT=8787 node apps/server/dist/main.js`.
