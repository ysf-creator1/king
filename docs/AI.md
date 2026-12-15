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
- Yapay zekâ hesaplaması arayüzü dondurmasın: Web Worker / ayrı iş parçacığı ya da parçalara bölünmüş hesap. Rakip hamlesi görsel olarak ≈ 1 sn (850–1150 ms) gecikmeyle gelsin (doğal his; kullanıcı geri bildirimi 15.12: daha hızlısı izlenemiyordu).
- Her rakip ayrı seviyede olabilir (Yeni oyun ekranında "rakipleri ayrı ayrı ayarla").

### Kolay seviye: uygulama notları (M2, 14.12.2026)

Belgenin sessiz kaldığı yerlerde seçilen varsayılanlar (`packages/ai/src/easy.ts`):

- **Basit kural (%30):** Ceza oyununda en küçük yasal kart. Koz oyununda açarken en büyük kart; izlerken eli şu an alan en küçük kart, alamıyorsa en küçük kart.
- **Koz rengi:** Kontrat rastgele seçilir ama koz seçilirse renk, elde en çok kartı olan renktir (eşitlikte rastgele). Rastgele koz rengi Kolay seviyede bile anlamsız olurdu.
- **Yeniden dağıtım:** Zayıf eli olan bot, seçen kendisiyse her zaman, değilse %50 olasılıkla ister.
- Bot kararları tohumlu ve saftır: rastgelelik durumu oturum kaydında (`aiRng`) tutulur, kayıttan devam eden oyun aynı kararlarla sürer.

### Orta, Zor, Ekstra zor: uygulama notları (M3, 14.12.2026)

Belgenin sessiz kaldığı yerlerde seçilen varsayılanlar (`packages/ai/src`):

- **Ortak değerlendirme (`heuristics.ts`):** Aşağıdaki sezgisel kurallar tek tek kodlanmadı. Her yasal kart için tek bir hesap yapılır ve kurallar bu hesaptan kendiliğinden çıkar.
  - Ceza oyunlarında maliyet: `P(eli alırım) × (beklenen ceza + açma yükü) − kartı elden çıkarmanın kazancı`.
  - Kozda değer: `P(eli alırım) − kartın ileride el alma değeri`.
  - "Güvenli altından gir", "renk yoksa en tehlikeli kartı at", "büyük kartları erken erit", "son oyuncuysan eli en küçük kartla al" testlerle denetlenir (`test/levels.test.ts`).
  - Ek paylar: renk bitirme; Kız/Erkek/Rıfkı'da ceza kartının rengini açmama; kozda yalnız en büyük kozla koz çekme.
- **Orta saymaz:** Oynanmış kartları hâlâ rakiplerde sanır. Yalnız kendi elini ve yerdeki kartları bilir.
- **Zor sayar:** `inference.ts` çıkarımlarını ve oynanmış kartları kullanır.
  - Kontrat seçiminde, bundan sonra yine seçecekse kolay cezalara (El Almaz, Kupa) o kontratın toplam puanının %5'i kadar ceza payı ekler ("kolay cezaları sona sakla"). %10 fazla geldi: çok iyi bir El Almaz elini bile harcatmıyordu.
- **Kontrat seçimi (Orta, Zor):** Her seçeneğin avantajı = adil pay (toplam puanın dörtte biri) − elle beklenen ceza. Kozda avantaj `(beklenen el − 3,25) × birim`, koz rengi beklenen el sayısı en yüksek renktir. Bütün cezalar eninde sonunda oynandığı için seçen, elinin en çok avantaj sağladığı kontratı seçer.
- **Ekstra zor (`expert.ts`):** Kart başına 200 örnek, kontrat seçiminde 40 örnek alır. Kontratı değerlendirirken koz için dört rengin hepsini dener.
  - Simülasyondaki oyuncular Zor gibi karar verir: kendi ellerini, oynanmış kartları ve simülasyonda gözledikleri renk yokluklarını bilirler (`simulate.ts`).
  - Kontrat ölçütü: beklenen puan − adil pay + Zor'un stratejik payı.
  - Güvenlik süresi 800 ms. Dolarsa o ana kadarki örneklerle (en az 8) karar verir.
  - Kararlar tohumludur, kayıttan devam eden oyun aynı kararlarla sürer. Tek istisna, süre sınırına takılan çok yavaş cihazlar.
- **Yeniden dağıtım:** Orta ve üstü, zayıf koz elinde her zaman ister.
- **İş parçacığı:** Bütün bot kararları Web Worker'da hesaplanır (`apps/web/src/game/bot.worker.ts`). Hesap süresi görsel gecikmeden (Normal hız 850–1150 ms, Hızlı 350–550 ms) düşülür. Worker yoksa ya da hata verirse aynı karar ana iş parçacığında hesaplanır.
- **Ölçülen güç** (eşli karşılaştırma: aynı dağıtım ve kontrat, sınanan koltukta iki seviye, el başına puan farkı):

  | Karşılaştırma | Fark |
  |---|---|
  | Orta − Kolay | +27 ile +88 (bütün kontratlar) |
  | Zor − Orta | +2 ile +21 (ceza oyunları); kozda ≈ 0 |
  | Ekstra zor − Zor | ≈ +40 |

  Tam partide (kontrat seçimi dahil, parti başına): Orta − Kolay ≈ +1100, Zor − Orta ≈ +120, Ekstra zor − Zor ≈ +650 (8 parti).
  - Kozda sayma bu değerlendirmeyle kazanç getirmedi. Kazanan kartın ileride el alma değeri düşük tutuldu (renkler azaldıkça kesilme riski artar); kozdaki asıl güç Ekstra zor'un örneklemesinden gelir.
- **Süre:** Varsayılan ayarlarla kart kararları ortanca ~50 ms, %95'i < 400 ms, en kötüsü (13 kartla açış) < 1 sn. Kontrat seçimi ~70 ms.
- **Çıkarım nedenleri (`InferenceReason`, Koç için):** `didNotFollow`, `noPenaltyDiscard`, `noTrumpRuff`, `couldNotOvertakeTrump`, `didNotDropPenalty`, `couldNotOvertakePenalty`, `ledOnlySuit`. Yalnız kuralların zorunlu kıldığı sonuçlar çıkarılır. `test/inference.test.ts` her kural açık ve kapalıyken binlerce hamlede gerçek ellerle hiç çelişmediğini denetler.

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

- **Derece:** En iyiye göre beklenen puan farkı ile: ≤ 5 → En iyi/İyi, 5–30 → Zayıf, > 30 ya da ceza alma olasılığı > %40 → Riskli (eşikleri ayarlanabilir tut; örnekleme gürültüsü içindeki fark İyi sayılır, bkz. "Koç: öneri kalitesi").
- **Gerekçeler kod tabanlıdır:** `ReasonCode` + parametre → Türkçe şablon metin. Örnekler:
  - `WONT_WIN_TRICK(card, highest)` → "Yerde ♠Q var, ♠10 bu eli almaz."
  - `NEXT_PLAYER_MAY_DUMP(player, penalty)` → "Ayşe senden sonra oynuyor. Maçası yoksa kupa atmak zorunda; eli alan kupayı yer."
  - `SHED_HIGH_CARD` → "Büyük maçanı şimdi eritmek, ileride zorla el alma riskini azaltır."
  - `PLAYER_VOID(player, suit, why)` → "Zeynep'te ♣ ve ♥ yok. 1. turda ♣ yerine ♦2 attı."
- Metinleri LLM ile üretme; çevrimdışı ve deterministik olmalı.
- Seviye (Başlangıç / Gelişen / Usta) yalnız **ne zaman ve ne kadar** gösterileceğini değiştirir, hesabı değil.
- "El analizi": el bitince insan oyuncunun her hamlesini koçun değerlendirmesiyle karşılaştırıp "Riskli" ve "Zayıf" hamleleri listeler.

### Koç: uygulama notları (M4, 15.12.2026)

- Kod: `packages/ai/src/coach.ts` (`adviseCard`, `adviseContract`, `rate`, `voidFacts`). Hesap Ekstra zor ile aynı: çıkarımlara uyan örneklenmiş dağıtımlar, her eş kart sınıfı için `rollout` (400 örnek, 1000 ms güvenlik süresi, en az 16 örnek). Ortak örnekler kullanıldığı için kartlar arası fark gürültüsü düşük.
- `rollout` artık isteğe bağlı olarak yerdeki elin sonucunu da yazar (`FirstTrickStats`): `winChance` (eli alma) ve `penaltyChance` (yerdeki elden ceza yeme) buradan gelir.
- Derece: aşağıdaki "Koç: öneri kalitesi" bölümüne bakın. Eşikler `RatingThresholds` ile değiştirilebilir.
- Gerekçe kodları (`Reason`, `coach.ts` başındaki listede açıklamalı): FORCED, ALL_EQUIVALENT, WONT_WIN_TRICK, OVERTAKEN, WINS_TRICK (kesin ya da olasılıkla), MAY_WIN_TRICK, TAKES_PENALTY, PENALTY_RISK, NEXT_PLAYER_MAY_DUMP, DUMP_AVOIDED, CLEAN_TRICK, SHED_HIGH_CARD, KEEPS_LOW_CARDS, KEEPS_HIGH_CARD, WASTES_LOW_CARD, SAVES_HIGH_CARD, WASTES_HIGH_CARD, CHEAPEST_WIN, OVERKILL, DUMPS_PENALTY, DISCARDS, RUFFS, DRAWS_TRUMPS, LEAD_SAFE, LEAD_WINS, EXPECTED, PLAYER_VOID; kontrat için TRUMP_STRONG, CONTRACT_VALUE, CLOSE_CONTRACT. Türkçe şablonlar `apps/web/src/i18n/tr.ts` → `coach.long` / `coach.short`, doldurma `apps/web/src/coach/reasonText.ts` (eski kayıttan gelen bilinmeyen kod boş metin olur, çökmez).
- Sonra oynayanın ceza atma uyarısı (NEXT_PLAYER_MAY_DUMP) o kartla eli alıp ceza yeme olasılığı %3'ü geçince verilir ve olasılığı söyler; metin koşulludur ("Maçası yoksa…"), rengi olmadığı biliniyorsa kesin dille söylenir. Uyarı yalnız eli alabilen kartta durur; önerilen kart eli almıyorsa onun gerekçesi DUMP_AVOIDED olur ("Ayşe Rıfkı'yı atsa bile sana gelmez").
- Web: koç ayrı bir Web Worker'da (`apps/web/src/game/coach.worker.ts`), botların Worker'ından bağımsız. Öneri tohumludur (oyun kimliği + an), aynı an hep aynı öneriyi verir.
- El analizi: insanın her kart hamlesi o anın önerisiyle derecelendirilir (`CoachMove`); eş kart oynanırsa seçeneğin derecesini alır. Öneri hamleden sonra gelirse hamle sonradan derecelendirilir. Kayıt `king.coachLog.v2` anahtarında (gerekçe kodları değişince v1 silinir), oyun kaydından ayrı tutulur; sonraki elde sıfırlanır.
- Öneri anahtarı (`adviceKey`) eldeki kartları da içerir: yeniden dağıtımda el numarası aynı kalır, eski el için hesaplanan öneri gösterilmez.
- Kontrat seçimi el analizine girmez (yalnız kart hamleleri); kontrat önerisi yalnız öneri desteği açıkken hesaplanır.

### Koç: öneri kalitesi (15.12.2026)

Kullanıcı "öneriler iyi değil" dedi; öneriler gerçek oyunlarda tek tek incelendi ve şunlar düzeltildi:

- **Oyun türüne göre hesap:** her seçenek o kontratın kendi puanlamasıyla el sonuna kadar oynatılır: kozda alınan her el +50, El Almaz'da her el −50, Son İki'de yalnız son iki el −180, cezalı oyunlarda yenen ceza kartları. Bu yüzden kozda el almaya, Son İki'de başta büyük kartları eritip (eli almak cezasızken: CLEAN_TRICK "Son iki el değil: bu eli almanın cezası yok") sonda el almamaya, cezalı oyunlarda cezadan kaçmaya göre öneri verir.
- **Öneri = en yüksek beklenen puan.** Bütün seçenekler aynı örneklerle denenir ve her farkın örnekleme gürültüsü (eşli standart hata) hesaplanır. "Fark gürültü içindeyse daha güvenli ya da alışılmış kartı öner" kuralı denendi: eşli güç karşılaştırmasında (560 el, 100 örnek) el başına −9,2 ± 3,2 puan kaybettirdi (Son İki −38, El Almaz −11, Kupa −9). Kaldırıldı.
- **Derece gürültüye duyarlı:** önerilen her zaman "En iyi". Kayıp ≤ 5 ya da ≤ 2 × gürültü → İyi; > 30 → Riskli; ceza olasılığı > %40 ve önerileninkinden en az 25 puan (yüzde) fazla → Riskli; yoksa Zayıf. Önerilen kart da aynı cezayı yiyorsa diğerleri yalnız bu yüzden Riskli olmaz.
- **Eş kartlar tek seçenek:** aynı renkte, aralarında rakiplerde olabilecek kart yok, ceza durumu aynı ve yerdeki eli ikisi de alıyor ya da almıyor (yerdeki kartlar el bitince çıkar). Gösterilen kart kozda en küçüğü, cezada en büyüğü; Neden? panelinde "Aynı sonuç: ♦9 ♦7".
- **Çelişki yok:** önerilen kartın gerekçelerinde onu kötüleyen cümle olmaz (KEEPS_HIGH_CARD, WASTES_LOW_CARD, WASTES_HIGH_CARD, OVERKILL). "%0 eli alır" yerine OVERTAKEN ("sonra gelenler geçer"), kesin el WINS_TRICK. Kozda yerdeki büyük kozun altında kozlamak "kozlarsın" değil WONT_WIN_TRICK.
- **Sezgiye ters öneriler açıklanır:** cezalı oyunda eli almak ya da kozda eli bırakmak önerildiğinde başa CLEAN_TRICK / SHED_HIGH_CARD, yoksa hesabın özeti EXPECTED ("bu kartla elin sonuna kadar beklenen puanın −40; en yakın seçenek ♠9 ile −43") gelir.
- **Çıkarım kanıtı doğru:** `InferenceFact.voidSuits` olgunun tek başına kanıtladığı yok renkleri verir; "♦ yok" ancak ♦'nin bütün kartlarını dışlayan bir olguyla gösterilir, yoksa "oynanan kartlardan anlaşılıyor".
- **Kontrat:** gerekçe CONTRACT_VALUE ("bu kartlarla beklenen −25; ortalama kartlarla −100"); ikinci seçenek de İyi ise CLOSE_CONTRACT.
