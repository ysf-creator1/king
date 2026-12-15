# Yayın: Oracle Cloud (Caddy) + GitHub Pages

Uygulama iki yerden sunulur (docs/SPEC.md §12):

- **GitHub Pages** (https://ysf-creator1.github.io/king/): her `main` gönderiminde `.github/workflows/pages.yml`.
  Çevrimiçi bölüm, depo değişkeni `KING_SERVER_URL` (örn. `wss://king.ornek.com/ws`) verilmişse o sunucuya bağlanır;
  verilmemişse "sunucu ayarlı değil" der. Çevrimdışı bölümler her durumda çalışır.
- **Oracle Cloud sunucusu**: Caddy (otomatik HTTPS) uygulamayı `/var/www/king`'ten sunar ve `/ws` yolunu oyun
  sunucusuna (`127.0.0.1:8787`, systemd hizmeti `king-server`) aktarır.

HTTPS için alan adı şart (service worker ve tarayıcıların `wss://` zorunluluğu). Ücretsiz alt alan adı da olur
(örn. DuckDNS: `king-rifki.duckdns.org` → sunucunun genel IP'si).

## Sunucuyu bir kez hazırlama (Ubuntu / Oracle Linux)

1. **Portlar:** OCI konsolunda VCN güvenlik listesine 80 ve 443 TCP girişi ekle. Sunucuda da aç:
   `sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT` (443 için aynısı),
   ardından `sudo netfilter-persistent save`.
2. **Node.js 24+** ve **Caddy** kur (Caddy: https://caddyserver.com/docs/install).
3. Kullanıcı ve klasörler:
   ```
   sudo useradd --system --no-create-home --shell /usr/sbin/nologin king
   sudo mkdir -p /opt/king-server /var/www/king
   sudo chown "$USER" /opt/king-server /var/www/king
   ```
4. `deploy/king-server.service` → `/etc/systemd/system/` (içindeki `ALAN_ADI`'nı değiştir), sonra
   `sudo systemctl daemon-reload && sudo systemctl enable king-server`.
5. `deploy/Caddyfile` → `/etc/caddy/Caddyfile` (`ALAN_ADI`'nı değiştir), `sudo systemctl reload caddy`.
6. Yayın kullanıcısının `king-server`'ı parolasız yeniden başlatabilmesi için `/etc/sudoers.d/king`:
   `<kullanıcı> ALL=(root) NOPASSWD: /usr/bin/systemctl restart king-server`

## Yayınlama

GitHub → Actions → **Sunucuya yayınla** (`.github/workflows/deploy.yml`, elle başlatılır). Gereken depo ayarları:

| Tür | Ad | Değer |
|---|---|---|
| Gizli (secret) | `ORACLE_HOST` | sunucunun IP'si ya da alan adı |
| Gizli | `ORACLE_USER` | SSH kullanıcısı (örn. `ubuntu`) |
| Gizli | `ORACLE_SSH_KEY` | yalnız bu iş için üretilmiş SSH özel anahtarı |
| Değişken (variable) | `KING_DOMAIN` | alan adı (örn. `king.ornek.com`) |
| Değişken | `KING_SERVER_URL` | `wss://<KING_DOMAIN>/ws` (Pages derlemesi de kullanır) |

İş akışı: sunucuyu (`apps/server/dist`, bağımlılıklar içinde) ve uygulamayı (kök yol `/`) derler, rsync ile
`/opt/king-server` ve `/var/www/king`'e kopyalar, `king-server`'ı yeniden başlatır ve `/health`'i denetler.

Elle denemek için: `npm run build -w @king/server && PORT=8787 node apps/server/dist/main.js`.
