# Pişti

Motorun doğru kaynağı. Kod: `packages/games/src/pisti/`.

## Masa

- 2 kişi (varsayılan) ya da 4 kişi: eşli (karşılıklılar takım) ya da tekli (herkes kendi adına; kullanıcı kararı, 26.12.2026). 52 kart.
- Yere 4 kart: üçü kapalı, üstteki açık (açık kart vale çıkarsa desteye geri sokulur). Herkese 4 kart. Eller bitince desteden yeniden 4'er kart dağıtılır.
- Dağıtanın sağındaki başlar; dağıtan her elde sağa geçer.

## Oynanış

- Sırayla birer kart atılır. Atılan kart yerdeki üst kartla aynı sayıdaysa ya da **vale** ise yerdekilerin hepsi alınır.
- **Pişti:** yerde tek kart varken aynısını atmak: 10 puan. Tek valeye vale: 20 puan. Valeyle tek (vale olmayan) kartı almak pişti değildir. Elin son kartıyla yapılan alma pişti sayılmaz. İlk dağıtımın yığını (dört kart) pişti olamaz.
- Deste ve eller bitince yerde kalanlar son alana gider.

## Puan

| Ne | Puan |
|---|---|
| Her vale, her as | 1 |
| Sinek ikili | 2 |
| Karo onlu | 3 |
| En çok kart (eşlide takımın toplamı; eşitlikte kimse) | 3 |
| Pişti / valeyle pişti | 10 / 20 |

Bir el sonunda biri 151'e ulaşınca oyun biter; en çok puanı olan kazanır (eşitse bir el daha).

## Masa ayarları

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Oyun kaç puan | 151 | 51, 101 |
| Kişi sayısı | 2 | 4 |
| 4 kişide (`mode`) | Eşli | Tekli |

## Yapay zekâ

Kolay: alabiliyorsa çoğunlukla alır, yoksa rastgele atar. Orta: pişti ve değerli yığını önce alır, valeyi saklar, atarken rakibin kolay alamayacağı kartı seçer. Zor: görülmeyen kartları sayar; her kart için rakibin hemen alma ihtimalini ve yığının değerini hesaplar. Ölçüm (400 oyun, el başına puan): Zor 16,96 – Kolay 9,82; Zor 16,13 – Orta 12,33; Orta 16,05 – Kolay 10,72. 4 kişi tekli (250 el, 26.12.2026): Zor 8,19 – Orta 6,18; Zor 9,58 – Kolay 5,25.

## Kaynak

[pagat.com/fishing/pishti.html](https://www.pagat.com/fishing/pishti.html) ve yaygın kahvehane kuralı.
