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
| İhaleyi alan sözünü tuttu | +aldığı el (6 deyip 8 alan +8; kullanıcı kararı, 26.12.2026) |
| İhaleyi alan battı | −ihale |
| Diğerleri | aldığı el sayısı |
| Diğerlerinden hiç el alamayan | −ihale |

İhalecinin (eşlide takımının) sözü tuttuğu an "BATMADI :)", artık tutamayacağı an "BATTI!" diye bir kez duyurulur; el sonuna dek oynanır. Koz maçada duyuru yoktur (herkesin ayrı sözü var).

## Masa ayarları

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Oyun türü | İhaleli tekli | İhaleli eşli; Koz maça |
| En düşük ihale | 5 | 4, 6, 7, 8 (eşli seçilince 8 olur; koz maçada yoktur) |
| El sayısı | 10 | 5, 13 |
| Büyütme zorunlu | Açık | Kapalı |
| Koz kırılmadan kozla açılmaz | Açık | Kapalı |
| Hiç el alamayana eksi | Açık | Kapalı: 0 |

- **Koz maça:** ihale yoktur, koz hep maçadır. Herkes sırayla kaç el alacağını söyler (en az 1). Tutan sözü kadar artı, tutamayan sözü kadar eksi yazar. Sözünden 1 ya da 2 fazla el puan getirmez; **3 ya da daha fazla alan da batar** ve sözü kadar eksi yazar (kullanıcı kararı, 26.12.2026). Oyunun ilk sözleri söylenirken bu, masanın ortasında herkese yazılır.

Yöreden yöreye değişen ve burada seçilen noktalar: puanlar 10 ile çarpılmaz; gömmeli batak yoktur; koz maçada fazla el için ek puan ve "el almaz" (0) sözü yoktur.

## Eşli

- Karşılıklı oturanlar eştir; el ve puan takımındır. İhale 8'den başlar; herkes geçerse ilk konuşana 7 ile kalır.
- **Koz söylenince ihalecinin eşi elini yere açar.** O eli herkes görür, el bitene dek açık kalır.
- İhaleci ilk eli **kendi elinden** açar ve iki eli de oynar: sıra eşine gelince kartı açık elden ihaleci seçer, eşi bekler. Eli açık el alırsa sonraki eli de oradan ihaleci açar.
- Renge uyma, büyütme ve koz kuralları açık el için de aynıdır.
- **Puan:** tutan takım **aldığı bütün elleri** yazar (9 deyip 10 alan +10), tutamayan ihale kadar eksi. Karşı takım aldığı eli yazar; hiç alamazsa ihale kadar eksi (ayar).

Kaynaklar (25.12.2026, bir oyuncunun notu üzerine): açık el [cikcik.com](http://www.cikcik.com/nasiloynanir/batak/BatakOyunu.htm) ve [kagitoyna.com](https://kagitoyna.com/esli-batak-oyna/); puan bu ikisi, [masa.io](https://masa.io/tr/games/eslibatak) ve [kozla.com.tr](https://kozla.com.tr/oyunlar/esli-batak). Ayrıldıkları yerler: masa.io ve kozla'da eşler kapalı elini kendi oynar (masa.io'da açık el seçenek); kagitoyna'da karşı takımın 1 el alması da batmadır. Bizde ayar yok, açık el eşlinin kuralıdır.

## Yapay zekâ

Yalnız `BatakView` görür (eşlide açık el herkese açık bilgidir; benzetimde o el dağıtılmaz, aynen kullanılır). Kolay: elini kabaca sayar, çoğu kartı rastgele atar. Orta: el sayımı ve basit oyun. Zor: görülmeyen kartları yüzlerce kez dağıtıp eli sonuna kadar oynatır; ihale, koz ve kart seçimi buna göredir. İhalede güçlü elde ara sıra atlayarak söyler (%70 tutacağı söze kadar); eşlide eşi en yüksek sözdeyse ancak çok güçlüyse (%80) üstüne çıkar, eşli eşik biraz daha cesurdur (%55). 22.12.2026 ölçümü (16 maç, 5 el, Zor–Orta karışık): Zor 430, Orta 346 puan; Zor 16 maçın 12'sini aldı. Ölçüm (el başına ortalama puan): Zor 2,90 – Kolay 1,49; Zor 2,57 – Orta 2,23; Orta 2,80 – Kolay 1,62. Koz maçada sözünü bir fazlayla geçen bot el almaktan kaçar. 26.12.2026, yeni puanla 60'ar el: tekli Zor 2,76 – Orta 2,50; koz maça Zor 2,17 – Orta 1,40 (240 Zor elinde 4 kez fazla aldığı, 17 kez eksik kaldığı için battı).

## Kaynak

Teklide fazla ellerin yazılması ve koz maçada fazla elle batma: [kagitoyna.com](https://kagitoyna.com/ihaleli-batak-oyna/), [iyimiboyle.com](https://www.iyimiboyle.com/batak-nasil-oynanir.html), [kozla.com.tr](https://kozla.com.tr/oyunlar).

Yaygın kahvehane kuralı ve [gamerules.com/rules/batak](https://gamerules.com/rules/batak/) ile karşılaştırıldı.
