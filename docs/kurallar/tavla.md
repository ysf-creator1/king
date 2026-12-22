# Tavla

Motorun doğru kaynağı. Kod: `packages/games/src/tavla/`.

## Masa

- 2 kişi, 15'er pul. Her oyuncu hanelerini kendi gözünden 1–24 sayar; 1–6 evidir. Başlangıç: 24'te 2, 13'te 5, 8'de 3, 6'da 5.
- Maçın ilk oyununda ikisi birer zar atar; büyük atan bu iki zarla başlar (eşitse yeniden).
- Sonraki oyunlarda önceki oyunu kazanan başlar ve kendi zarını atar (kahvehane kuralı).
  Turnuva tavlasında (küplü) her oyun yine ilk zarla başlar.

## Oynanış

- Zar atılır, her zar bir pulu o kadar hane ilerletir. Çift gelirse dört kez oynanır.
- İki ya da daha çok rakip pulu olan haneye (kapı) gidilmez. Tek rakip pulu olan haneye gelen onu **kırar**; kırılan pul ortaya çıkar.
- Kırık pulu olan, önce onu rakibin evinden içeri sokar; sokamazsa oynayamaz.
- Zarların olabildiğince çoğu oynanır. Yalnız biri oynanabiliyorsa ve ikisi de ayrı ayrı oynanabiliyorsa büyüğü oynanır.
- Oynanacak yer yoksa sıra geçer.
- **Toplama:** 15 pulun hepsi evdeyse pullar dışarı alınır. Zar tam tutmuyorsa, daha yukarıda pul kalmadığında en yukarıdaki pul toplanır.

## Puan

| Durum | Sayı |
|---|---|
| Oyunu alan (pullarını önce toplayan) | 1 |
| Mars: rakip hiç pul toplamadan bitiren | 2 |

Maç 5 sayıya kadar sürer.

## Masa ayarları

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Maç kaç sayı | 5 | 1, 3, 7 |
| Mars | Açık | Kapalı: hep 1 sayı |

Seçilen noktalar: katlama küpü yok (Turnuva tavlasında olacak); "mars" yalnız 2 sayıdır, üç kat (backgammon) yoktur.

## Ekran

Pula dokununca gidebileceği yerler yeşillenir; birine dokunulur. Tur bitene dek **Geri al** ile adımlar geri alınır, **Tamam** ile sıra rakibe geçer. Rakibin son hamlesinin vardığı haneler çerçeveli görünür.

## Yapay zekâ

Her şey açık; gelecekteki zar bilinmez. Kolay: çoğu zaman en iyi hamleyi, bazen rastgele oynar. Orta: oynanabilecek her sıranın sonucunu değerlendirir (yol farkı, açık pul riski, kapılar, kırık pullar). Zor: en iyi altı sıra için rakibin 21 zar ihtimalini ve en iyi cevabını hesaba katar. Ölçüm (300 oyun): Zor – Orta 184–116, Zor – Kolay 286–14, Orta – Kolay 271–29 (Kolay sonra biraz güçlendirildi).

## Kaynak

Yaygın kahvehane kuralı; [bkgm.com/rules.html](https://www.bkgm.com/rules.html) ile karşılaştırıldı.
