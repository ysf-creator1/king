# Okey

Motorun doğru kaynağı. Kod: `packages/games/src/okey/`.

## Masa

- 4 kişi, herkes kendi adına. 106 taş: 4 renk (sarı, mavi, siyah, kırmızı) × 1–13 × 2, artı 2 sahte okey.
- Bir taş açılır: **gösterge** (sahte okey gösterge olamaz). Aynı rengin bir fazlası **okeydir** (13'ten sonra 1).
- Okey her taşın yerine geçer. Sahte okey, okeyin kendi değeri yerine oynanır.
- Başlayan 15, diğerleri 14 taş alır. İlk başlayan kurayla belli olur, her elde sağdakine geçer.

## Oynanış

- Sıra sağa döner (ekranda: sen → sağdaki → karşıdaki → soldaki).
- Başlayan çekmeden bir taş atar. Sonrakiler ortadan ya da solundaki oyuncunun son attığı taştan **bir taş çeker**, sonra **bir taş atar**.
- **Per:** seri (aynı renk, art arda, en az 3 taş; 12-13-1 olur, 13-1-2 olmaz) ya da küt (aynı sayı, farklı renk, 3–4 taş).
- **Bitiş:** 15 taştan biri ortaya kapatılır, kalan 14 taşın hepsi perdedir ya da 14 taş 7 çifttir.
- Ortadaki taş bitince el berabere kalır, puan yazılmaz.

## Puan

| Olay | Diğer üç oyuncudan düşen |
|---|---|
| Normal bitiş | 2 |
| Okey atarak bitiş | 4 |
| Yedi çiftle bitiş | 4 |
| Çiftle ve okey atarak | 8 |
| Göstergenin eşini ilk turda gösterme | 1 (bitişten ayrı, hemen) |

Herkes 20 puanla başlar. Biri 0 ya da altına inince oyun biter; en çok puanı kalan kazanır (eşitlikte berabere).

## Masa ayarları

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Başlangıç puanı | 20 | 10, 15, 20, 30 |
| Gösterge puanı | Açık | Kapalı |
| Yedi çiftle bitme | Açık | Kapalı |
| Katlama (okeyle ya da çiftle bitiş 2 kat) | Açık | Kapalı: hep 2 puan |

Yöreden yöreye değişen ve varsayılanı seçilen noktalar: çift + okey birlikte 8 sayılır; gösterge yalnız ilk taşını atmadan gösterilir; eş oyunu yoktur.

## Yapay zekâ

Yalnız `OkeyView` görür. Kolay: gevşek oynar, göstergeyi unutabilir. Orta: elini değerlendirip en az işe yarayanı atar. Zor: ayrıca hangi taşların işine yarayacağını sayar ve sağındakine yarayacak taşı atmamaya çalışır. Ölçüm (1000 el, iki Zor iki Kolay): Zor 656, Kolay 311 el kazandı.

## Kaynak

Yaygın kahvehane kuralı ve [pagat.com/rummy/okey.html](https://www.pagat.com/rummy/okey.html) ile karşılaştırma için yazıldı; yöre farkları ayarlara kondu.
