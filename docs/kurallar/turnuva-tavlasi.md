# Turnuva tavlası

Tavla (docs/kurallar/tavla.md) kurallarıyla oynanır; üstüne maç sayısı, katlama küpü,
Crawford kuralı ve üçlü mars gelir. Kaynak: uluslararası tavla (backgammon) maç kuralları.

## Katlama küpü

- Oyun 1 değerinde başlar; küp ortadadır.
- Sırası gelen oyuncu **zar atmadan önce** katlayabilir (küp ortadaysa ya da kendisindeyse).
- Rakip **kabul ederse** oyunun değeri iki katına çıkar ve küp ona geçer: sonraki katlamayı yalnız o yapabilir.
- Rakip **pes ederse** oyun biter; katlayan küpün katlamadan önceki değeri kadar sayı alır.
- Maçı zaten kazanmış sayılmayan oyuncu katlayabilir (puanı maç sayısının altında).

## Sayı

| Bitiş | Sayı |
|---|---|
| Tek | 1 × küp |
| Mars: kaybeden hiç pul toplamadı | 2 × küp |
| Üçlü mars: kaybeden hiç pul toplamadı ve pulu kırıkta ya da kazananın evinde | 3 × küp |

## Crawford kuralı

Bir oyuncu maça bir sayı kalınca (puanı maç − 1 olunca) oynanan **ilk oyunda** küp kullanılmaz.
Sonraki oyunlarda yine kullanılır. Bir maçta bir kez uygulanır.

## Masa ayarları

| Ayar | Seçenekler | Varsayılan |
|---|---|---|
| Maç kaç sayı (`matchTo`) | 3, 5, 7, 11 | 5 |
| Crawford (`crawford`) | açık / kapalı | açık |
| Üçlü mars (`backgammon`) | açık / kapalı (kapalıyken en çok 2 kat) | açık |

## Yapay zekâ

- Kolay: erken katlar (tahmini şans %60 üstü; bilerek kötü katlama), her teklifi kabul eder. Yeni oyuncu kabul/pes adımını görsün diye.
- Orta: kazanma şansı %72'yi geçince katlar, %28'in altında pes eder.
- Zor: %68–%93 arasında katlar (daha iyiyse oynayıp mars arar), %24'ün altında pes eder;
  pes edince maç bitecekse her zaman kabul eder.
- Kazanma şansı konum değerlendirmesinden kestirilir ve 600 oyunluk ölçümle ayarlanmıştır.
- Ölçüm: tek oyunda zor ortaya 167–133, kolaya 161–39; orta kolaya 139–61 (Kolay katlamaya başladıktan sonra, 200 oyun; sayı ortalaması da güçlünün lehine).

## Varsayılan olarak seçilenler

- Sonucu kesinleşen oyun kaybedene sorulur (docs/kurallar/tavla.md → Kesinleşen oyun); sayı küple çarpılır.
- Jacoby kuralı ve otomatik katlama yok (maç oyununda zaten kullanılmaz).
- Altı kapısı kapalı olan (kırık pulu giremeyen) oyuncu sıra almaz, katlayamaz da; bir kapı açılınca sıra gelir.
- Yeniden katlama (beaver) yok.
