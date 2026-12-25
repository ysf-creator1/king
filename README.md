# Oyunhane

Kahvehane oyunları tek uygulamada: kart, okey, tavla, satranç, dama, domino ve kelime oyunları. Tarayıcıda çalışır, telefona ya da bilgisayara uygulama gibi kurulur ve **internetsiz** oynanır.

| Bölüm | Oyunlar |
|---|---|
| Kart oyunları | King (Rıfkı), Batak, Gömmeli Batak, Pişti, Pis Yedili, Papaz Kimde, 3-5-8 |
| Taş oyunları | Okey, 101, Perişan, Domino, Kastet |
| Tahta oyunları | Tavla, Turnuva tavlası, Dama, Satranç |
| Kelime oyunları | Kelime Dizmece, Kelime Yarışı, Word Race (İngilizce) |

Hepsi oynanabilir, tek başına ya da arkadaşlarla (plan: `docs/OYUNHANE.md`).

Oyna: https://ysf-creator1.github.io/king/

## King

- **Bilgisayara karşı oyna:** 3 yapay zekâ rakip. Kolay, Orta, Zor ve Ekstra zor seviyeleri var. Yapay zekâ hiçbir seviyede başka oyuncunun elini görmez.
- **Eğitici mod:** Koç sana kart önerir ve nedenini açıklar. 52 kart takibi, kural dersleri ve bulmacalar da var.
- **Hesap tut:** Arkadaşlarınla gerçek kartla oynadığın oyunun puanını tutar. Sonucu paylaşılabilir bir görsel olarak verir.
- **Masa kuralları:** Masadan masaya değişen kurallar ayarlanabilir. Koz yükseltme, kupa kırılma, ilk N el ceza gibi ayarlar profil olarak kaydedilir.
- **Arkadaşlarla oyna:** Oda kur, 6 haneli kodu ya da davet bağlantısını paylaş. Boş koltuklara yapay zekâ oturur. Bağlantın koparsa yerine yapay zekâ oynar, dönünce koltuğun geri gelir. Hesap yok; sunucu her oyuncuya yalnız kendi elini gönderir. (İnternet gerekir; diğer bölümler internetsiz çalışır.)

## Kurulum (oyuncular için)

1. Sitedeki oyunu aç.
2. Uygulama olarak kur:
   - **iPhone:** Safari'de Paylaş ve ardından **Ana Ekrana Ekle**.
   - **Android:** Chrome menüsünden **Uygulamayı yükle**.
3. Kurduktan sonra internet olmadan da açılır. Yeni sürüm, internet varken ve ana ekrandayken kendiliğinden yüklenir.

## Geliştirme

Gerekenler: Node.js 24 veya üstü (`.nvmrc`).

```sh
npm install
npm run dev                   # http://localhost:5173
npm run dev -w @king/server   # çevrimiçi oyun sunucusu, port 8787 (geliştirmede uygulama buna bağlanır)
npm run check                 # lint + tip denetimi + birim testleri
npm run test:e2e              # derleme + çevrimdışı ve çevrimiçi uçtan uca testler (ilk sefer: cd apps/web && npx playwright install chromium)
npm run build                 # apps/web/dist
npm run icons -w @king/web    # ikonları ve menü resimlerini kaynak resimden yeniden üretir
```

### Yapı

```
packages/engine   Oyun motoru: kurallar, puanlama, durum (saf TypeScript)
packages/ai       Yapay zekâ ve Koç: yalnız oyuncunun görebildiği bilgiyle çalışır
packages/games    King dışındaki oyunlar (Okey...): kurallar, görüş, yapay zekâ
packages/protocol Çevrimiçi oyun mesajları ve doğrulaması
apps/web          PWA arayüzü (Vite + React)
apps/server       Çevrimiçi oyun sunucusu (Node + WebSocket); yayın: deploy/README.md
docs/             Kurallar, ürün tanımı, yapay zekâ ve tasarım belgeleri
design/           Ekran tasarımları
```

Ayrıntılar `docs/SPEC.md` ve `docs/KURALLAR.md` belgelerinde.

## Yol haritası

| Aşama | İçerik |
|---|---|
| M0 ✓ | İskelet, test altyapısı, tasarım değerleri, gömülü fontlar, çevrimdışı PWA |
| M1 ✓ | Oyun motoru ve bütün masa ayarları |
| M2 ✓ | Oyun masası ve Kolay yapay zekâ ile oynanabilir tam oyun |
| M3 ✓ | Orta, Zor ve Ekstra zor yapay zekâ |
| M4 ✓ | Eğitici mod |
| M5 ✓ | Hesap tut ve paylaşım görseli |
| M6 ✓ | Kart desenleri, ayarlar, dersler, cilalama, yayın (GitHub Pages) |
| M7 | Çevrimiçi oyun: kod hazır ve testli; sunucu yayını bekliyor |

Bundan sonrası Oyunhane planında: `docs/OYUNHANE.md`.

## Lisans

Kod [MIT](LICENSE) lisanslıdır. Fraunces ve Inter yazı tipleri SIL Open Font License 1.1 ile dağıtılır (`apps/web/src/assets/fonts/OFL-*.txt`). Kelime oyunlarının sözlüğü Zemberek kök listesinden üretilir (Apache License 2.0; `packages/games/src/words/KAYNAK.md`). Kart, taş ve satranç çizimleri, uygulama ikonu ve menü resimleri bu projeye özgüdür.

Kurallar için yararlanılan kaynaklar `docs/KURALLAR.md` belgesinin sonunda listelidir.
