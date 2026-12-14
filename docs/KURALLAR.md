# King (Rıfkı) — Oyun kuralları ve puanlama

Bu belge oyun motorunun **tek doğru kaynağıdır**. Kurallar masadan masaya değiştiği için her farklılık bir **masa ayarı** (`TableRules`) olarak tanımlanır. Varsayılan değerler "Klasik King" profilidir.

## 1. Temel

| Konu | Değer |
|---|---|
| Oyuncu | 4, herkes kendi adına (takım yok) |
| Deste | 52 kart, renk başına A (en yüksek) K Q J 10 9 8 7 6 5 4 3 2 (en düşük) |
| Dağıtım | Herkese 13 kart |
| Oyun yönü | Saat yönünün tersine (ayar: `direction: "ccw" \| "cw"`, varsayılan `ccw`) |
| Parti | 20 el. 12 ceza + 8 koz |
| Kazanan | 20 el sonunda puanı en yüksek olan |

## 2. Oyun türleri (kontratlar)

### Cezalar (koz yok)

| Ceza | Cezalı kart / durum | Birim puan | El toplamı |
|---|---|---|---|
| El Almaz | Alınan her el | −50 | −650 |
| Kupa Almaz | Alınan her kupa (♥) | −30 | −390 |
| Erkek Almaz | Alınan her papaz (K) ve vale (J) | −60 | −480 |
| Kız Almaz | Alınan her kız (Q) | −100 | −400 |
| Son İki | Son iki elin her biri | −180 | −360 |
| Rıfkı | Kupa papazı (K♥) | −320 | −320 |

### Koz

Seçen oyuncu koz rengini belirler (♠ ♥ ♦ ♣, kozsuz yok). Alınan her el **+50**, el toplamı **+650**.

### Sıfır toplam kontrolü

12 cezanın toplamı (her biri 2 kez) = 2 × (650+390+480+400+360+320) = **−5200**.
8 kozun toplamı = 8 × 650 = **+5200**.
Varsayılan puanlarla oyun sonunda dört oyuncunun toplamı **her zaman 0** olur. Hesaplayıcı ve motor bunu doğrulama olarak kullanır (puanlar ayardan değiştirilirse kontrol yeni toplamlara göre yapılır).

## 3. Seçim düzeni

`selectionMode`:

- **`secmeli` (varsayılan):** Her oyuncu oyun boyunca 5 kez seçer: **3 ceza + 2 koz**. Aynı ceza türü bütün oyunda en fazla **2 kez** seçilebilir (`maxPerPenalty: 2`). Koz toplamı 8.
- **`naturel`:** Oyunlar sabit sırayla oynanır. Varsayılan sıra: El Almaz, Kupa Almaz, Erkek Almaz, Kız Almaz, Son İki, Rıfkı, aynısı bir kez daha (12 el), ardından 8 koz eli (seçen oyuncu rengi belirler). *Bu sıra varsayımdır; ayarlanabilir liste olarak tut.*

Seçim sırası:

- İlk elde **♦2'yi tutan oyuncu** seçer (`firstSelector: "twoOfDiamonds" | "random" | "manual"`).
- Sonra seçim sırası oyun yönünde bir sonraki oyuncuya geçer.
- **Seçen oyuncu ilk kartı açar.**

Seçim kısıtları:

- `firstHandsPenaltyOnly: number` (varsayılan **1**): İlk N elde koz seçilemez. Bazı masalar 5 kullanır.
- Oyuncunun kalan hakkı yoksa o türü seçemez (örn. 2 koz hakkını kullandıysa yalnız ceza).
- Bir ceza 2 kez oynandıysa artık seçilemez.
- Son ellerde bir oyuncunun yalnızca belli seçenekleri kalabilir; motor her zaman geçerli seçenekleri listeler.

## 4. El oynanışı — ortak kurallar

1. **Renk izleme zorunlu:** Açılan renkten kartın varsa o renkten atmak zorundasın.
2. Eli, açılan rengin en büyük kartı alır. Koz oyununda koz atıldıysa en büyük koz alır.
3. Eli alan bir sonraki eli açar.

## 5. Koz oyunu kuralları

| Ayar | Varsayılan | Açıklama |
|---|---|---|
| `trumpMustRuff` | açık | Açılan renk elinde yoksa koz atmak zorunlu (kozun varsa). |
| `trumpMustOvertake` | açık | **Yükseltme zorunlu.** Koz atman gerekiyorsa ve yerdeki en büyük kozdan büyük kozun varsa büyüğünü atmak zorundasın. |
| `overtakeScope` | `trumpLed` | `trumpLed`: yalnız el kozla açıldığında. `anyTrump`: koz atılan her durumda. |
| `noTrumpLeadUntilBroken` | açık | Koz "kırılmadan" (daha önce bir ele koz atılmadan) kozla el açılamaz. Elinde yalnız koz kaldıysa açabilirsin. |
| `kingEndsGame` | kapalı | "King yapma": bir oyuncu koz elinde belirlenen sayıda el alırsa oyun biter. Seçenekler: `off`, `10`, `11`, `13` (kaynaklar farklı sayı veriyor). |
| `misdealIfWeakTrumpHand` | açık | Koz elinde 10'dan büyük kartı olmayan oyuncu yeniden dağıtım isteyebilir. |

## 6. Ceza oyunu kuralları

| Ayar | Varsayılan | Açıklama |
|---|---|---|
| `penaltyMustOvertake` | kapalı | Cezalarda büyük atma zorunluluğu: rengi izlerken yerdeki en büyük karttan büyüğün varsa onu atmak zorundasın. Bazı masalar kullanır. |
| `noHeartLeadUntilBroken` | açık | **Kupa Almaz ve Rıfkı'da** kupa kırılmadan (bir ele kupa atılmadan) kupa ile el açılamaz. Elinde yalnız kupa varsa açabilirsin. |
| `mustDiscardPenaltyWhenVoid` | açık | Açılan renk elinde yoksa cezalı kartı atmak zorunlu (varsa): Kupa Almaz'da kupa, Kız'da kız, Erkek'te K/J, Rıfkı'da K♥. El Almaz ve Son İki'de serbest. |
| `mustDropPenaltyWhenBeaten` | açık | **Ceza kartı tutulamaz:** Açılan rengi izlerken, o renkte yerde senin ceza kartından büyük bir kart varsa ceza kartını atmak zorundasın (Kız, Erkek, Rıfkı için; örn. yerde A♥ varsa K♥ inmek zorunda). |
| `endWhenPenaltiesGone` | açık | Bütün ceza kartları alındığında el biter, kalan kartlar oynanmaz (Kupa, Kız, Erkek, Rıfkı). El Almaz ve Son İki 13 el oynanır. |

## 7. Masa profili

`TableRules` nesnesi kaydedilebilir ve adlandırılabilir profiller halinde tutulur ("Klasik King", "Bizim masa" vb.). Yeni oyun ekranında profil seçilir; Kurallar ekranında düzenlenir; "Varsayılana dön" Klasik profile döner.

Puan değerleri de profile dahildir (`scores: { elAlmaz: -50, kupa: -30, erkek: -60, kiz: -100, sonIki: -180, rifki: -320, koz: 50 }`).

## 8. Motorun doğrulaması gereken durumlar (test listesi)

- Renk izleme, renk yokken koz zorunluluğu, yükseltme (iki kapsamla).
- Koz / kupa kırılmadan açma yasağı ve "elinde yalnız o renk kaldı" istisnası.
- Renk yokken ceza kartı atma zorunluluğu (her ceza türü için).
- Ceza kartı tutulamaz kuralı (Kız, Erkek, Rıfkı).
- Erken bitiş (cezalar bitince) ve puanın doğru dağılması.
- Seçim hakları: 3 ceza + 2 koz, ceza başına en fazla 2, ilk N el ceza.
- Sıfır toplam: rastgele 10.000 tam oyun simülasyonunda toplam her zaman 0.
- Her ayar kapatıldığında ilgili kısıtın kalktığı.

## 9. Belgenin sessiz kaldığı durumlar: motorun varsayılanları

M1'de (14.12.2026) seçildi. Testler bu davranışları denetler; değiştirmek için önce burayı güncelle.

**Masa ve sıra**

- Koltuklar 0–3. `ccw` yönünde sıradaki oyuncu `(koltuk + 1) % 4`, `cw` yönünde `(koltuk + 3) % 4`. Arayüz koltukları buna göre yerleştirir.
- Seçme sırası her elde oyun yönünde bir sonraki oyuncuya geçer. Yeniden dağıtımda seçen değişmez.
- Bir el bitince motor bekler (`handComplete`), sonraki el `nextHand` eylemiyle başlar. Son elden sonra doğrudan oyun sonu gelir.
- Puanı en yüksek olan birden çok oyuncu varsa hepsi kazanan sayılır.

**Kırılma**

- Koz, bir ele herhangi bir koz atıldığı anda kırılır: koz kesmek ya da elinde yalnız koz kalanın kozla açması. Kupa da aynı şekilde kırılır. Kırılma her elde sıfırlanır.

**Koz yükseltme (`trumpMustOvertake`)**

- Kozla açılan elde yükseltme her iki kapsamda (`trumpLed`, `anyTrump`) geçerlidir.
- `anyTrump` ile `trumpMustRuff` kapalıysa: rengi olmayan oyuncu koz dışı bir kart atabilir. Koz atarsa ve yerdeki en büyük kozu geçebiliyorsa geçen bir koz atmak zorundadır.
- Yerdeki kozu geçemiyorsan istediğin kozu atarsın (koz kesme zorunluysa yine koz atarsın).

**Ceza kuralları**

- `mustDropPenaltyWhenBeaten`, `penaltyMustOvertake` kuralından önce gelir. Örnek: Erkek'te yerde ♠Q var, elinde ♠K ♠J ♠3 var. ♠J'yi atmak zorundasın, ♠K'yi değil.
- Birden çok ceza kartın geçiliyorsa (örn. yerde ♠A, elinde ♠K ve ♠J) bunlardan istediğini atarsın.
- `mustDiscardPenaltyWhenVoid` Rıfkı'da yalnız K♥ için geçerlidir. Diğer kupaları atmak zorunlu değildir.
- Erken bitişte (`endWhenPenaltiesGone`) ellerde kalan kartlar oynanmaz ve açılmaz.

**King yapma (`kingEndsGame`)**

- Yalnız koz ellerinde sayılır. Bir oyuncunun o eldeki el sayısı ayarlanan sayıya ulaşınca el sonuna kadar oynanır ve normal puanlanır. Ardından parti biter ve **kazanan King yapan oyuncudur** (puan sırası ne olursa olsun).
- Naturel düzende de geçerlidir. Parti erken bittiği için toplam 0 olmaz. Doğrulama oynanan ellerin toplamına göre yapılır.

**Yeniden dağıtım (`misdealIfWeakTrumpHand`)**

- Koz seçildikten sonra ve ilk kart atılmadan önce istenebilir. Elinde J, Q, K ya da A olmayan **her oyuncu** isteyebilir, sırası beklenmez.
- Kartlar yeniden dağıtılır, aynı oyuncu yeniden seçer. Önceki seçim iptal olur ve hakkı geri gelir, yani isterse ceza da seçebilir. Ceza ellerinde yeniden dağıtım yoktur. Sayı sınırı yoktur.

**Seçim düzeni**

- `naturel`: Ceza elleri seçim beklemeden başlar. Koz elinde seçen oyuncu yalnız rengi seçer. `firstHandsPenaltyOnly` ve `maxPerPenalty` bu düzende kullanılmaz. Parti `naturelOrder` listesindeki kontrat sayısı kadar el sürer.
- Ayar sınırları: `maxPerPenalty` 2–12 arası olabilir (2'den az olursa 12 ceza hakkı dolmaz, seçim tıkanır). `firstHandsPenaltyOnly` 0–12 arası olabilir (herkes ilk 12 elde 3 kez seçer ve 3 ceza hakkı vardır). Bu sınırlarda seçim hiçbir zaman tıkanmaz.
- `firstSelector: "random"` tohumlu rastgelelikle seçer: aynı tohumla hep aynı oyuncu çıkar.

## Kaynaklar

- pagat.com — Rıfkı (Turkish King): https://www.pagat.com/compendium/rifki.html
- Wikipedia — Turkish king: https://en.wikipedia.org/wiki/Turkish_king
- oyunkutuphanesi.com — King: https://www.oyunkutuphanesi.com/oyun/king
- kagitoyna.com — King Oyna (ilk 5 el ceza, kontrat sınırları): https://kagitoyna.com/king-oyna/
- cetinsgame.com — King masa kuralları ayarları: https://cetinsgame.com/oyun/king
