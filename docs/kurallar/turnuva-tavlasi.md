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

Tavla ile aynı ağ ve dört seviye (docs/kurallar/tavla.md).

- Küp kararı kazanma ve mars ihtimalinden, maç puanına göre hesaplanır (Janowski formülleri). Oynayıp mars aramak daha kazançlıysa katlamaz; kabul etmek pes etmekten iyiyse kabul eder.
- Ekstra zor hesaba uyar; Zor ve Orta seviyeleri kadar yanılır. Pes edince maç bitecekse her zaman kabul ederler.
- Kolay: erken katlar (şansı %60 üstü; bilerek kötü katlama), her teklifi kabul eder. Yeni oyuncu kabul/pes adımını görsün diye.
- Ölçüm (tam maç): Orta – Kolay %89, Zor – Orta %77, Ekstra zor – Zor %74; Zor – eski Zor %71.

## Varsayılan olarak seçilenler

- Sonucu kesinleşen oyun kaybedene sorulur (docs/kurallar/tavla.md → Kesinleşen oyun); sayı küple çarpılır.
- Oyunun sonlarında pes etme ve pes teklifi vardır (docs/kurallar/tavla.md → Pes etme); sayı küple çarpılır.
- Jacoby kuralı ve otomatik katlama yok (maç oyununda zaten kullanılmaz).
- Altı kapısı kapalı olan (kırık pulu giremeyen) oyuncu sıra almaz, katlayamaz da; bir kapı açılınca sıra gelir.
- Yeniden katlama (beaver) yok.
