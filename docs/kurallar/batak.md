# Batak

Motorun doğru kaynağı. Kod: `packages/games/src/batak/`, ortak el kuralları `packages/games/src/cards/`.

## Masa

- 4 kişi, 52 kart, herkese 13 kart. Sıra sağa döner. Dağıtan her elde sağa geçer.
- Varsayılan **ihaleli tekli**: herkes kendi adına. Oyun 10 el sürer, en çok puan kazanır.

## İhale

- Dağıtanın sağındaki başlar. Söz 5'ten başlar, her söz öncekinden büyük olur, en çok 13.
- Geçen bir daha konuşamaz. Son kalan ihaleyi alır; 13 diyen hemen alır.
- Herkes geçerse ihale ilk konuşana en düşüğün bir eksiğiyle (4) kalır.
- İhaleyi alan **kozu söyler** ve ilk eli açar.

## Oynanış

- Açılan renge uyulur; yerdeki kartı **geçebilen geçer** (büyütme). Üstüne koz atılmışsa büyütmek gerekmez.
- Renk yoksa **koz atılır**, yerde koz varsa geçebilen büyütür. Koz da yoksa istenen kart atılır.
- **Koz kırılmadan** (bir ele koz atılmadan) kozla açılmaz; elinde yalnız koz kalan açabilir.
- Eli en büyük koz, koz yoksa açılan rengin en büyüğü alır; alan sonraki eli açar.

## Puan

| Durum | Puan |
|---|---|
| İhaleyi alan sözünü tuttu | +ihale |
| İhaleyi alan battı | −ihale |
| Diğerleri | aldığı el sayısı |
| Diğerlerinden hiç el alamayan | −ihale |

## Masa ayarları

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Oyun türü | İhaleli tekli | İhaleli eşli; Koz maça |
| En düşük ihale | 5 | 4, 6, 7, 8 (eşli seçilince 8 olur; koz maçada yoktur) |
| El sayısı | 10 | 5, 13 |
| Büyütme zorunlu | Açık | Kapalı |
| Koz kırılmadan kozla açılmaz | Açık | Kapalı |
| Hiç el alamayana eksi | Açık | Kapalı: 0 |

- **Eşli:** karşılıklı oturanlar eştir; el ve puan takımındır.
- **Koz maça:** ihale yoktur, koz hep maçadır. Herkes sırayla kaç el alacağını söyler (en az 1). Tutan sözü kadar artı, tutamayan sözü kadar eksi yazar. Fazladan el puan getirmez.

Yöreden yöreye değişen ve burada seçilen noktalar: puanlar 10 ile çarpılmaz; gömmeli batak yoktur; koz maçada fazla el için ek puan yoktur.

## Yapay zekâ

Yalnız `BatakView` görür. Kolay: elini kabaca sayar, çoğu kartı rastgele atar. Orta: el sayımı ve basit oyun. Zor: görülmeyen kartları yüzlerce kez dağıtıp eli sonuna kadar oynatır; ihale, koz ve kart seçimi buna göredir. İhalede güçlü elde ara sıra atlayarak söyler (%70 tutacağı söze kadar); eşlide eşi en yüksek sözdeyse ancak çok güçlüyse (%80) üstüne çıkar, eşli eşik biraz daha cesurdur (%55). 22.12.2026 ölçümü (16 maç, 5 el, Zor–Orta karışık): Zor 430, Orta 346 puan; Zor 16 maçın 12'sini aldı. Ölçüm (el başına ortalama puan): Zor 2,90 – Kolay 1,49; Zor 2,57 – Orta 2,23; Orta 2,80 – Kolay 1,62.

## Kaynak

Yaygın kahvehane kuralı ve [gamerules.com/rules/batak](https://gamerules.com/rules/batak/) ile karşılaştırıldı.
