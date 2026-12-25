# Gömmeli Batak

Motorun doğru kaynağı. Kod: `packages/games/src/uclubatak/`, ortak el kuralları `packages/games/src/cards/`.

## Masa ve ihale

- 3 kişi, 52 kart: herkese 16, dipte kapalı 4. Herkes kendi adına. Dağıtan her elde sağa geçer.
- İhale dağıtanın sağından, 7'den başlar; her söz öncekinden büyük, en çok 16. Pas diyen bir daha konuşamaz.
- Son kalan alır, 16 diyen hemen alır. Herkes pas derse ihale ilk konuşana 6 ile (en düşüğün bir eksiği) kalır.

## Kart indirme (gömme)

- İhaleyi alan **önce kozu söyler**, sonra yerdeki 4 kapalı kartı **görmeden** elinden 4 kart seçip kapalı indirir. İndirince yerdeki 4 kart ona gelir (kullanıcı kararı, 25.12.2026; kaynakların çoğu da böyle).
- Yerden gelenleri de indirilenleri de **yalnız ihaleyi alan görür** (kullanıcı kararı, 25.12.2026; Vikipedi "herkes görür" der). İndirilenler oyuna girmez, el sayılmaz. El bitince ikisi de gösterilir.
- **Önce yerdekiler alınır** (ayar): 4 kart görülüp alınır, sonra 4 kart indirilir.

## Oynanış ve puan

- İlk eli ihaleci açar. Renge uyulur, geçebilen geçer, renk yoksa koz atılır, koz kırılmadan kozla açılmaz (Batak ile aynı; ayarı yok).
- İhaleci tutarsa +söz, batarsa −söz. Öbürleri aldığı el kadar; hiç el alamayan −söz.

## Masa ayarları

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| El sayısı (`rounds`) | 6 | 3, 9, 12 |
| En düşük ihale (`minBid`) | 7 | 6, 8 |
| Önce yerdekiler alınır (`open`) | Kapalı | Açık |

## Yapay zekâ (25.12.2026 ölçümü, el başına ortalama)

Olağan oyun: Zor 4,40 – Orta 3,40. Kartlar önce açılınca: Zor 4,56 – Orta 3,13; Zor 4,66 – Kolay 2,45; Orta 4,37 – Kolay 2,85.
Zor, yerdekileri ve rakip elleri dağıtıp kart indirerek oynatır.

## Kaynak

Kaynaklar 16 + 4 dağıtımda birleşir ([Vikipedi](https://tr.wikipedia.org/wiki/G%C3%B6mmeli_batak), [mynet](https://www.mynet.com/batak-nasil-oynanir-kurallari-nedir-190101215644), [iyimiboyle](https://www.iyimiboyle.com/batak-nasil-oynanir.html), [Uludağ Sözlük](https://www.uludagsozluk.com/k/g%C3%B6mmeli-batak/)); en düşük ihale (5, 7, 8) değişir, 7 seçildi.
