# Satranç

Motorun doğru kaynağı. Kod: `packages/games/src/satranc/`. Uluslararası satranç kuralları (süre yok).

## Oynanış

- 2 kişi. Beyaz başlar; çok oyunlu maçta renkler her oyunda değişir.
- Bütün hamleler: rok (iki yan), geçerken alma, terfi (vezir, kale, fil, at). Hamle üretimi bilinen konum sayılarıyla (perft) sınanır.

## Bitiş

- **Mat** eden kazanır. "Pes et" oyunu kaybettirir.
- **Berabere** (kendiliğinden biter, istemek gerekmez): pat; aynı konumun üç kez gelmesi; 50'şer hamle alışsız ve piyonsuz geçmesi; mat edecek taş kalmaması (şah–şah, şah ve tek hafif taş, aynı renk karelerde filler). Herkes yarım puan alır.

## Ayarlar

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Kaç oyun | 1 | 3, 5 |

## Masa

- Taşa dokununca gidebileceği kareler yanar; sürüklemek de olur. Son hamle ve şah çekilen kare işaretli.
- Alınan taşlar ve taş üstünlüğü ("+3") plakada, hamleler Türkçe harflerle yazılır: Ş şah, V vezir, K kale, F fil, A at.
- Bilgisayara karşı **İpucu** var (çevrimiçinde yok).

## Yapay zekâ

Yalnız `SatrancView` görür (gizli bilgi yok). Alfa-beta, sıralama tablosu ve alışları sonuna kadar götüren sakin arama. Kolay: 1–2 hamle ve bilerek şaşar; Orta: 3 hamle, 12 bin konum; Zor: 160 bin konum (bilgisayarda en çok yarım saniye, ayrı iş parçacığında). İlk hamle birkaç bilinen açılıştan seçilir.
