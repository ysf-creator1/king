# Kastet

Motorun doğru kaynağı. Kod: `packages/games/src/kastet/`. Kurallar için kullanıcının verdiği kaynak (23.12.2026): <https://www.ciftokey.com/kurallar-kastet.htm>.

## Oynanış

- 2, 3 ya da 4 kişi (varsayılan 4). Okey taşları, gösterge ve okey Okey'deki gibi. Herkese 14 taş.
- **Per:** aynı renkten en az üç ardışık sayı (12-13-1 olmaz) ya da aynı sayıdan üç-dört farklı renk. Açmak için sayı şartı yok, taş atılmaz.
- Sırası gelen ya elinden yere **en az bir taş** koyar ya da ortadan **bir taş çeker**; ikisinde de sıra geçer.
- **Yer herkesindir:** perler bölünür, birleştirilir, baştan dizilir. Sıra biterken yerdeki her per geçerli olmalı ve yerden taş eksilmemelidir. Yerdeki okey de başka yerde kullanılabilir ama ele alınamaz.
- Elinde 22 taş olan çekemez: taş koyar ya da pas geçer. Yerde en çok 26 per olur.

## Puan

- Bitiren **−50**; öbürleri elinde kalanların sayı toplamını yazar. Okey ve sahte okey, okeyin sayısı kadardır.
- Ortadaki taş biter ve herkes art arda pas geçerse el kapanır, herkes elindekini yazar.
- Son elin sonunda en az puan kazanır.

## Ayarlar

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Oyun türü | Tekli | Eşli (4 kişide karşılıklı; puanlar toplanır) |
| Kaç el | 5 | 1–99 (3, 5, 11 hızlı seçenek) |

## Kaynakta açık olmayan yerlerde seçilenler

- Taş koyan aynı turda ayrıca çekmez; "Onayla" sırayı bitirir.
- Konacak taşı olan da isterse çekebilir.
- Kaynaktaki "yerde 26 per doluyken çift koyma" kuralı alınmadı: 26 pere pratikte ulaşılmıyor.
- Taş bitince el kapanışı (yukarıda).

## Masa

**Yere indir**, seçim yokken ıstakada yan yana duran bütün hazır perleri indirir; perin bir taşı ortaya sürüklenince de bütün per birlikte iner. Taş seçilince uyduğu perler yanar; seçiliyken **Yere indir** o taşlar için yeri bilgisayara dizdirir; **Yeni per** yerdeki ve eldeki seçili taşlardan grup kurar. Onaydan önce her adım geri alınır. Taşlar yer dolana kadar büyük kalır; sığmayınca doluluk yaklaşık %80'e inecek kadar küçülür, yer açılınca yine büyür (telefonda 38 → en az 22 px genişlik; 101 ile ortak: `fitTiles.ts`); yanlış taşa dokunmak yalnız seçimi değiştirir. **İpucu** (yalnız bilgisayara karşı) en çok taşı indiren dizilişi taslak olarak koyar.

## Yapay zekâ

Yalnız `KastetView` görür. Zor: yerdeki ve elindeki bütün taşlarla en çok taşı indiren dizilişi tam arar (`arrange.ts`; ortalama 7 ms), okeyi gerekmedikçe saklar. Orta: hazır perleri indirir ve işler; takılınca üç turda bir kadar yeri yeniden dizmeyi akıl eder. Kolay: yalnız hazır perler, arada bir işler. Ölçüm (40 oyun, 5 el): Zor–Orta 35–5, Orta–Kolay 40–0.
