# Yapay zekâ rakipler ve Koç

## 1. Değişmez kural: gizli bilgi yok

**Hiçbir zorluk seviyesinde yapay zekâ, başka bir oyuncunun elini göremez.** Ekstra zor seviyesi de dahil.

Bunu "dikkat ederek" değil, **mimariyle** garanti et:

- Motor (`engine`) tam durumu (`GameState`) tutar. Bu tip yapay zekâ modülüne **hiç verilmez**.
- Yapay zekâ yalnızca `PlayerView` alır. Motor bunu her hamlede o oyuncu için üretir:
  - kendi eli,
  - oynanmış bütün kartlar ve hangi elde kimin attığı (`trickHistory`),
  - yerdeki kartlar, kimin açtığı, sıra kimde,
  - kontrat, koz rengi, kırılma durumları (koz kırıldı mı, kupa kırıldı mı),
  - puanlar, alınan el sayıları, alınan ceza kartları (açık oynanır),
  - herkesin elinde kaç kart kaldığı,
  - masa kuralları (`TableRules`).
- `ai/` klasörü `GameState` tipini **import edemez** (ESLint `no-restricted-imports` kuralı ekle).
- Test: Yapay zekâya verilen nesnede başka oyuncunun eline ait hiçbir kart bulunmadığını kontrol eden bir birim testi yaz. Ayrıca aynı `PlayerView` ile, rakip elleri farklı dağıtılmış iki oyunda yapay zekânın **aynı kararı** verdiğini test et.

### Çıkarımlar (herkese açık bilgiden)

`inference.ts` modülü `PlayerView`'dan şu çıkarımları üretir. Hem Zor/Ekstra zor yapay zekâ hem de Koç ve "Kart takibi" ekranı kullanır:

- **Renk bitti:** Oyuncu açılan rengi izlemediyse o renk elinde yoktur.
- **Zorunluluktan çıkarım:** Örn. Kupa Almaz'da renk izlemeyen oyuncu kupa atmadıysa kupası da yoktur (`mustDiscardPenaltyWhenVoid` açıksa). Koz oyununda renk izlemeyen ve koz atmayan oyuncunun kozu yoktur (`trumpMustRuff` açıksa). Yükseltme zorunluyken küçük koz atan oyuncunun daha büyük kozu yoktur.
- **Kalan kartlar:** 52 − oynananlar − kendi elin = bilinmeyen kartlar; her rakibin kaç kartı kaldığı bilinir.

## 2. Zorluk seviyeleri

| Seviye | Kart oynama | Kontrat seçimi |
|---|---|---|
| **Kolay** | Yasal kartlardan çoğunlukla rastgele (≈%70), bazen basit kural (≈%30): "ceza kartını alacaksan en küçüğü at". | Elin gücüne bakmadan, kalan haklardan rastgele. |
| **Orta** | Kontrata özel sezgisel kurallar (aşağıda). Çıkan kartları **saymaz**, yalnız o anki ele bakar. | Basit el gücü puanı: koz için uzun ve güçlü renk; cezalar için o cezaya karşı güvenlik puanı. |
| **Zor** | Orta + kart sayma: çıkan kartları ve renk bitti çıkarımlarını kullanır. "Güvenli altından girme", kalan büyük kartları takip. | El değerlendirmesi + kalan hakların stratejik kullanımı (kolay cezaları sona saklama gibi). |
| **Ekstra zor** | Zor + **olasılık örneklemesi** (Monte Carlo / determinizasyon): bilinmeyen kartları çıkarımlara uyan rastgele dağılımlarla 200–500 kez dağıtır, her yasal kart için eli sonuna kadar Zor politikasıyla oynatır, beklenen puanı en iyi kartı seçer. Süre bütçesi ≈ 300–800 ms (ayarlanabilir). | Aynı örnekleme ile her seçeneğin beklenen puanı. |

Notlar:

- Örneklemede dağılımlar **yalnız çıkarımlara** dayanır; gerçek dağılıma asla bakılmaz.
- Yapay zekâ hesaplaması arayüzü dondurmasın: Web Worker / ayrı iş parçacığı ya da parçalara bölünmüş hesap. Rakip hamlesi görsel olarak 400–900 ms gecikmeyle gelsin (doğal his).
- Her rakip ayrı seviyede olabilir (Yeni oyun ekranında "rakipleri ayrı ayrı ayarla").

### Kolay seviye: uygulama notları (M2, 14.12.2026)

Belgenin sessiz kaldığı yerlerde seçilen varsayılanlar (`packages/ai/src/easy.ts`):

- **Basit kural (%30):** Ceza oyununda en küçük yasal kart. Koz oyununda açarken en büyük kart; izlerken eli şu an alan en küçük kart, alamıyorsa en küçük kart.
- **Koz rengi:** Kontrat rastgele seçilir ama koz seçilirse renk, elde en çok kartı olan renktir (eşitlikte rastgele). Rastgele koz rengi Kolay seviyede bile anlamsız olurdu.
- **Yeniden dağıtım:** Zayıf eli olan bot, seçen kendisiyse her zaman, değilse %50 olasılıkla ister.
- Bot kararları tohumlu ve saftır: rastgelelik durumu oturum kaydında (`aiRng`) tutulur, kayıttan devam eden oyun aynı kararlarla sürer.
- Henüz yazılmamış seviyeler (Orta, Zor, Ekstra zor) Yeni oyun ekranında "Yakında" olarak kilitli; `policyFor` bunları şimdilik Kolay'a düşürür.

### Orta seviye sezgisel kurallar (başlangıç seti)

- **Genel ceza:** Eli almamak için yerdeki en büyük kartın hemen altındaki en büyük kartı at ("güvenli altından gir"). Renk yoksa en tehlikeli kartını (ceza kartı ya da yüksek kart) at.
- **El Almaz / Son İki:** Yüksek kartları erken erit. Son İki'de son iki ele küçük kart sakla.
- **Kupa / Rıfkı:** Kupa kırılınca kısa renklerden çık. Rıfkı'da K♥ tehlikedeyse kupa açılmasını bekleme.
- **Kız / Erkek:** Ceza kartın tekse (yalnız) o rengi açtırmaktan kaçın.
- **Koz:** Kozla açıp rakiplerin kozunu çek, uzun rengi sonra oyna.

## 3. Koç (eğitici mod)

Koç, insan oyuncunun `PlayerView`'unu kullanır (aynı bilgi sınırı). Zor ya da Ekstra zor değerlendirmesini çalıştırır ve şunları üretir:

```ts
type Advice = {
  best: Card;
  options: { card: Card; rating: "enIyi" | "iyi" | "zayif" | "riskli"; expected: number; reasons: ReasonCode[] }[];
  facts: ReasonCode[];   // örn. ZEYNEP_VOID_HEARTS
};
```

- **Derece:** En iyiye göre beklenen puan farkı ile: ≤ 5 → En iyi/İyi, 5–30 → Zayıf, > 30 ya da ceza alma olasılığı > %40 → Riskli (eşikleri ayarlanabilir tut).
- **Gerekçeler kod tabanlıdır:** `ReasonCode` + parametre → Türkçe şablon metin. Örnekler:
  - `WONT_WIN_TRICK(card, highest)` → "Yerde ♠Q var, ♠10 bu eli almaz."
  - `NEXT_PLAYER_MAY_DUMP(player, penalty)` → "Ayşe senden sonra oynuyor. Maçası yoksa kupa atmak zorunda; eli alan kupayı yer."
  - `SHED_HIGH_CARD` → "Büyük maçanı şimdi eritmek, ileride zorla el alma riskini azaltır."
  - `PLAYER_VOID(player, suit, why)` → "Zeynep'te ♣ ve ♥ yok. 1. turda ♣ yerine ♦2 attı."
- Metinleri LLM ile üretme; çevrimdışı ve deterministik olmalı.
- Seviye (Başlangıç / Gelişen / Usta) yalnız **ne zaman ve ne kadar** gösterileceğini değiştirir, hesabı değil.
- "El analizi": el bitince insan oyuncunun her hamlesini koçun değerlendirmesiyle karşılaştırıp "Riskli" ve "Zayıf" hamleleri listeler.
