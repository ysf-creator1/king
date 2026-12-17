# King (Rıfkı) — Ürün ve teknik spec

Bağlantılı belgeler:
- `docs/KURALLAR.md`: kurallar, puanlama, masa ayarları (motorun doğru kaynağı)
- `docs/AI.md`: yapay zekâ seviyeleri, bilgi sınırı, Koç
- `docs/TASARIM.md`: ekranlar, tasarım belirteçleri, yelpaze el, kart desenleri, UX ilkeleri
- `design/screens/*.png`: ekran görüntüleri

## 1. Ürün özeti

Türk usulü King (Rıfkı) oyununu telefonda ve bilgisayarda **internetsiz** oynatan uygulama (PWA); ileride arkadaşlarla çevrimiçi oyun (M7). Üç ana bölüm:

1. **Bilgisayara karşı oyna:** 3 yapay zekâ rakip; Kolay, Orta, Zor, Ekstra zor.
2. **Yardımcılar** (eski adıyla Eğitici mod): 52 kart takibi, renk bitti göstergesi, kalan ceza sayacı, geri al, dersler. Tek tek açılıp kapanır. Koç önerileri 17.12.2026'da gizlendi (§5).
3. **Hesap tut (Hesaplayıcı):** Arkadaşlarla gerçek kartla oynanan oyunun puanını tutar, sonucu paylaşılabilir görsel olarak verir.

Dil: Türkçe (metinler tek bir sözlük dosyasında; ileride başka dil eklenebilsin).

## 2. Teknoloji (karar: PWA)

Uygulama App Store / Play Store'a konmayacak; GitHub'da açık kaynak (MIT) yayınlanacak, Oracle Cloud sunucusundan ve GitHub Pages'ten sunulacak, internetsiz de oynanacak. Bu yüzden Expo yerine **kurulabilir web uygulaması (PWA)** seçildi (14.12.2026).

- **Vite + React + TypeScript**, PWA: `vite-plugin-pwa` (Workbox). İlk açılışta bütün dosyalar önbelleğe alınır; "Ana ekrana ekle" ile iPhone, Android ve bilgisayarda uygulama gibi açılır, internetsiz çalışır. Yeni sürüm çıkınca sessizce güncellenir.
- Oyun motoru ve yapay zekâ **saf TypeScript paketleri** (arayüzden bağımsız, Node'da test edilebilir). Aynı motor M7'de oyun sunucusunda da çalışır.
- Durum yönetimi: Zustand.
- Kalıcı veri: IndexedDB (oyun kaydı, hesap geçmişi), küçük ayarlar için localStorage. Hesap yok, reklam yok.
  - *Karar (M2, 14.12.2026):* Süren oyunun kaydı (tek yuva, ≈5 KB) **localStorage'a eşzamanlı** yazılır (`king.currentGame`). IndexedDB yazması eşzamansız olduğu için hamleden hemen sonra kapatılan ya da yenilenen sayfada son hamle kayboluyordu (e2e testi yakaladı). Büyüyen veriler (hesap geçmişi, M5) IndexedDB'de kalır (`apps/web/src/game/storage.ts`).
- Yedek: Hesaplayıcı geçmişi ve ayarlar için **dışa aktar / içe aktar (JSON)**. Not: iPhone Safari, ana ekrana eklenmemiş sitelerin verisini uzun süre kullanılmazsa silebilir; uygulama "Ana ekrana ekle" ipucu gösterir.
- Ekstra zor yapay zekâ ve Koç hesabı **Web Worker**'da çalışır (arayüz donmaz).
- Görsel paylaşım: görsel `<canvas>` ile çizilir, Web Share API (`navigator.share` + dosya) ile paylaşılır; desteklenmezse PNG indirilir.
- Animasyon: CSS geçişleri / Web Animations API; "Hareketi azalt" (`prefers-reduced-motion` + uygulama ayarı).
- Test: Vitest (motor, yapay zekâ, bileşen; jsdom + Testing Library), Playwright (uçtan uca, çevrimdışı açılış).
- İleride istenirse aynı kodla Capacitor üzerinden Android APK üretilebilir (GitHub Releases).

### Klasör yapısı

```
packages/engine      # kurallar, durum makinesi, puanlama, PlayerView üretimi
                     #   "@king/engine"      tam API (GameState dahil)
                     #   "@king/engine/view" yalnız oyuncunun görebildikleri (ai bunu kullanır)
packages/ai          # seviyeler, inference, koç (yalnız @king/engine/view görür)
packages/protocol    # (M7) çevrimiçi mesajlar, doğrulama, koltuk döndürme (yalnız @king/engine/view görür)
apps/web             # PWA: ekranlar, bileşenler, temalar, desteler, i18n
apps/server          # (M7) çevrimiçi oyun sunucusu (Node + ws), deploy/ yayın dosyaları
docs/, design/       # belgeler ve tasarım
```

## 3. Oyun motoru (`engine`)

- Saf, deterministik, tohumlu (seeded) rastgelelik: aynı tohum aynı dağıtım. Yeniden oynatma ve test için.
- Durum makinesi: `deal → select (kontrat) → play (13 el ya da erken bitiş) → score → sonraki el … → gameOver`.
- API önerisi:
  - `createGame(rules, seed, players)`
  - `legalContracts(state, player)`
  - `legalCards(state, player)` (bütün masa ayarlarına göre)
  - `apply(state, action)` (saf; yeni durum döner)
  - `viewFor(state, player): PlayerView`
  - `scoreHand(...)`
- Her hamle olay olarak kaydedilir (`GameEvent[]`): geri alma, el analizi, kayıttan devam ve hata ayıklama için.
- Kaydet / devam et: oyun her hamlede yerel olarak kaydedilir; Ana menüdeki "Kaldığın yerden devam et" bunu açar.

## 4. Bilgisayara karşı oyna

- **Yeni oyun:** seçim düzeni (Seçmeli / Naturel), zorluk (hepsi için ya da rakip başına), masa kuralları profili, yardımcılar kısayolu, rakip adları.
- **Kontrat seçimi ekranı** (tasarlanacak): sıra sendeyse kalan hakların, seçilebilir kontratlar (kullanılmış olanlar kilitli, nedeni yazılı), koz seçiliyorsa renk seçimi. Koç açıksa burada da öneri verir ("Elin kozda güçlü: ♠ 6 kart, A K Q"); şu an gizli (§5).
- **Masa:** `docs/TASARIM.md` §3.
- **El sonu özeti:** kim ne aldı, puanlar, ceza kartları kimde; "El analizi"ne geçiş (koç açıksa; şu an gizli, §5).
- **Oyun sonu:** sıralama, istatistik, "Görsel olarak paylaş" (Paylaşım görseli ile aynı bileşen).
- **İstatistik** (M6): biten oyunlar `king.stats`'a yazılır; ana menüdeki "İstatistik" ekranı özet, sıra dağılımı, rakip seviyesi ve kontrat başına ortalamaları gösterir (TASARIM "İstatistik ve erişilebilirlik"). Başarımlar sonraya bırakıldı.

## 5. Eğitici mod → Yardımcılar

**Karar (17.12.2026, kullanıcı): koç gizli.** Öneriler iki kez elden geçirildi (AI.md "Koç: öneri kalitesi", "Koç: öneri = Ekstra zor'un hamlesi") ama güven vermedi: en güçlü bot da aynı durumda iki denemenin %79'unda aynı kartı seçer, öneri ise kesin doğru gibi görünüyordu ve varsayılan olarak her hamlede çıkıyordu.

- **Gizlenen** (koçun hesabına dayanır): kart ve kontrat önerisi, Neden? paneli, hamle değerlendirmesi, el analizi, seviyeler, çalışma türü, öneri zamanlaması. Koç hiç hesaplanmaz, Worker'ı açılmaz.
- **Kalan** (açık bilgiye dayanır): oynanamaz kartları soluklaştırma, 52 kart takibi, renk bitti göstergesi, kalan ceza sayacı, geri al; kural turu ve bulmacalar. Ekranın adı "Yardımcılar".
- **Anahtar:** `apps/web/src/game/training.ts` → `COACH_ENABLED`. `true` yapılınca aşağıdaki tasarımın tamamı geri gelir. Koç kodu ve testleri duruyor (testler depoya `coachEnabled: true` verir). Kapalıyken eski kayıttaki koç destekleri `withoutCoach` ile yok sayılır ve ilk ayar değişikliğinde kapalı olarak yazılır. Açarken `e2e/offline.spec.ts`'teki "koç Worker'ı yok" denetimini tersine çevir.

Aşağısı koç açıkken geçerli olan özgün tasarımdır.

**Seviyeler** (desteklerin varsayılanlarını belirler; destekler tek tek değiştirilebilir):

| Seviye | Varsayılan |
|---|---|
| Başlangıç | Bütün destekler açık, öneri hemen görünür |
| Gelişen | Öneri sorunca gelir; takip ve uyarılar açık |
| Usta | Yalnız kart takibi; el sonunda hata analizi |

**Destekler** (her biri açılıp kapanır):

1. Önerilen kart ve nedeni
2. Oynanamaz kartları soluklaştır
3. 52 kart takip şeridi/paneli (çıkan kartlar: **soluk** ya da **canlı**)
4. Renk bitti göstergesi (kimde hangi renk yok)
5. Kalan ceza sayacı (örn. kalan kupa / kız)
6. Hamle değerlendirmesi (her hamleden sonra İyi / Riskli / Hata)
7. Geri al (son hamleyi geri alma hakkı)

**Öneri zamanlaması:** Hemen / Sorunca / El bitince.

**Çalışma türleri:**

- **Rehberli oyun:** gerçek oyun, yanında koç.
- **Kural turu:** 7 oyun türü için kısa, etkileşimli dersler (her biri 3–5 adım, ön ayarlı ellerle).
- **Bulmacalar:** "Bu durumda hangi kart?" Ön ayarlı durumlar, tek doğru ya da derecelendirilmiş cevap, açıklama. JSON ile eklenebilir olsun.
- **El analizi:** el/oyun sonunda hata raporu.

**Uygulama notları (M6, 15.12.2026):** Ders ve bulmaca içeriği `apps/web/src/learn/content/lessons.json` ve `puzzles.json` (Türkçe). Metinde `{S10}` kart, `{H}` renk simgesi olur. Sahnede sen güneydesin; yerdeki kartlar atılış sırasıyla yazılır, koltuklar sondan geriye hesaplanır. Yasal kartları motor (`legalPlays`) belirler. `learn/model.test.ts` bütün içeriği motorla denetler: kartlar geçerli ve tekrarsız, kabul edilen/derecelenen kartlar yasal, bulmacada en az iki yasal kart ve bir "en iyi" kart. Yeni ders ya da bulmaca eklemek için JSON'a kayıt eklemek yeter. 8 ders (temel + 7 oyun türü, 3–5 adım) ve 8 bulmaca var. İlerleme `king.learn`.

## 6. Hesap tut (Hesaplayıcı)

- **Kurulum:** 4 oyuncu adı (düzenlenebilir), oturum adı ("Cuma King gecesi"), masa kuralları profili (seçim hakları ve puanlar için).
- **El girişi:** El no ve seçen otomatik ilerler (seçen elle değiştirilebilir). Kontrat çipleri: kullanılmış olanlar üstü çizili ve kilitli ("Kupa 2/2"). Koz için renk seçimi.
- Her oyuncu için −/+ ile sayı girilir (alınan el, kupa, kız, erkek, son iki eli, Rıfkı, koz eli); puan anında hesaplanır.
- **Doğrulama:** toplam kart/el sayısı kontrata uymalı (13 el, 13 kupa, 8 erkek, 4 kız, 2 son el, 1 Rıfkı). Uymuyorsa "Eli kaydet" pasif ve kırmızı uyarı.
- **Haklar:** oyuncu başına kalan ceza/koz hakkı görünür; hakkı olmayan seçemez.
- **Tablo:** bütün eller; bir satıra dokununca düzenle / sil. Geri al.
- **Oyun sonu:** sıfır toplam kontrolü ("Toplam puan 0 · hesap doğrulandı ✓").
- **Paylaşım görseli:** 1080×1350 PNG. Kazanan, sıralama ve çubuklar, 3 öne çıkan bilgi (en çok el alan, Rıfkı'yı yiyen, en iyi koz eli), tarih. Tema: Çuha yeşili / Gece / Krem. Paylaş menüsüyle (WhatsApp vb.) gönderilir ya da galeriye kaydedilir.
- Geçmiş oturumlar listesi; eski oturumu aç ve görseli yeniden üret.

### Uygulama notları (M5, 15.12.2026)

- Kod: `apps/web/src/scorekeeper/` (`model.ts` saf mantık, `shareCard.ts` görsel, `repository.ts` kayıt, `store.ts` durum), ekranlar `apps/web/src/screens/calc/`. Haklar ve puanlar motorun fonksiyonlarıyla hesaplanır (`contractOptions`, `selectionRights`, `handTotal`, yeni `handUnits`).
- **Oyuncu sırası:** Oyuncular oyun yönünde oturuş sırasıyla girilir; seçen her elde listede bir sonrakine geçer. Bu yüzden `rules.direction` Hesaplayıcı'da kullanılmaz. Seçen elle değiştirilirse sonraki el o kişiden devam eder.
- **Girilen sayı** kontratın birimidir (alınan el, kupa, papaz/vale, kız, son iki el, Rıfkı, koz eli); puan = sayı × birim puan. Kontrat değişince sayılar sıfırlanır. Toplam kontratın birimine ulaşınca bütün "+" düğmeleri kilitlenir: fazla giriş yapılamaz, yalnız eksik uyarısı kalır.
- **Koz rengi sorulmaz** (kullanıcı kararı, 15.12.2026): puanı etkilemez. Yeni ellerde `trump` hep `null`; ilk sürümde girilmiş renkler tabloda görünmeye devam eder.
- **Düzenleme:** Düzenlenen el kendi hakkını geri alır (haklar o el dışarıda bırakılarak hesaplanır). **Silme:** seçmeli düzende her el; naturel düzende yalnız son el (kontrat sırası elin sırasına bağlı). **Geri al** bellekteki son 30 değişikliği geri alır; başka hesap açılınca sıfırlanır.
- **King yapma** (`kingEndsGame`) Hesaplayıcı'da da geçerli: koz elinde sınıra ulaşan oyuncu kazanır, parti biter. Kurulumda masa kuralları profili seçilir (M6; birden çok profil varsa).
- **Öne çıkanlar:** "En çok el alan" yalnız El Almaz ve koz ellerini sayar (yalnız bunlarda her el tek tek girilir). Eşitlikte adlar birlikte yazılır.
- **Kayıt:** Bütün hesaplar IndexedDB'de tek anahtarda (`calc.sessions`). En son değişen hesap localStorage'a da eşzamanlı yazılır (`king.calc.latest`) ve açılışta birleştirilir: el kaydedilir kaydedilmez sayfa kapansa da kaybolmaz. Yedek: listede "Dışa aktar / İçe aktar" (JSON, `king.calc-history`); içe aktarmada aynı kimlikte yeni olan kalır, bozuk kayıt atlanır.
- **Paylaşım görseli** 540×675 mantıksal birimde canvas'a çizilir, 2 kat ölçekle 1080×1350 PNG olur. Tek düğme: "Paylaş" → telefonun paylaş menüsü (WhatsApp vb.), görsel dosya olarak gider. Web Share API yalnız güvenli bağlantıda (HTTPS) çalışır; desteklenmezse aynı düğme PNG indirir ve panelde nedeni yazar. Telefonda denemek için `npm run dev:https` (önce `sh scripts/dev-cert.sh <bilgisayarın IP'si>`). Seçilen tema hatırlanır (`king.calc.shareTheme`). Oyun sürerken başlık "X önde", altta "El n/20 · oyun sürüyor".
- **Bilgisayara karşı oyun** sonunda aynı panel açılır ("Görsel olarak paylaş"); insan "Ben" yazılır, tek başına kazandıysa başlık "Kazandım!".

## 7. Ayarlar

- Kart desenleri (5 deste) ve "Büyük köşe rakamları"
- El sıralaması (renk sırası, büyükten küçüğe / küçükten büyüğe)
- Oynama biçimi: sürükle / dokun-seç / tek dokunuşla oyna
- Oyun hızı (rakip gecikmesi), ses, titreşim, "Hareketi azalt"
- Masa kuralları profilleri
- Yardımcılar

**Uygulama notları (M6, 15.12.2026):** Ayarlar `king.settings` (eski `oneTapPlay` alanı `playStyle`'a taşınır). Masa kuralları profilleri `king.ruleProfiles`: "Klasik King" yerleşik ve değişmez; düzenlenmek istenince "Bizim masa" adıyla kopyası açılır ve seçilir. En fazla 12 profil. Puanlar tam sayı, cezalar ≤ 0, koz ≥ 0 (en çok 9990). Yeni oyun ve Hesaplayıcı kurulumu seçili profili kullanır; seçim düzeni (Seçmeli/Naturel) oyun başına ezilebilir. Naturel sırası şimdilik düzenlenmez (varsayılan sıra).

## 8. Kabul ölçütleri

- Uçak modunda bütün çevrimdışı özellikler çalışır (Playwright testi: `apps/web/e2e/offline.spec.ts`).
- `docs/KURALLAR.md` §8'deki bütün testler geçer; 10.000 rastgele oyun simülasyonunda kural ihlali ve sıfır toplam hatası yok.
- `docs/AI.md` §1'deki "gizli bilgi yok" testleri geçer.
- Ekstra zor hamle kararı orta seviye bir Android telefonda ≤ 1 sn; arayüz donmaz (60 fps animasyon korunur).
- Ekranlar `design/screens` ile görsel olarak uyumlu; dokunma alanları ≥ 44 pt; metin kontrastı ≥ 4.5:1.

**Uygulama notları (M6, 15.12.2026):**
- Çevrimdışı: `apps/web/e2e/offline.spec.ts` internet kesikken bütün bölümleri dener: Ekstra zor rakiplerle bir el (bot Worker'ı; koç gizli olduğu için Worker'ının açılmadığı da denetlenir), hesaplayıcıda el kaydı ve yenileyince geri gelmesi, ders, bulmaca, deste seçimi, istatistik. Başarısız istek olmamalı: Worker dosyası yüklenemezse oyun sessizce ana iş parçacığına düşer, test bunu böyle yakalar.
- Dokunma alanı, kontrast ve etiketler `apps/web/e2e/a11y.spec.ts` ile her ekranda denetlenir (axe-core + 44 px ölçümü); belirteç kontrastları ayrıca `tokens.test.ts`.
- Ekstra zor süresi: masaüstünde (Apple Silicon) en ağır kararda (13 kartla açış, Kupa Almaz) bir örnek ≈ 2,2 ms, 200 örnek ≈ 450 ms; kontrat seçiminde 40 örnek ≈ 60 ms. Bütçe 800 ms dolunca karar o ana kadarki örneklerle verilir (en az 8, `levels.test.ts` denetler); aşım en çok bir örnektir. Bu yüzden masaüstünden 10 kat yavaş bir telefonda bile karar ≈ 0,82 sn'de çıkar; yavaş cihazda daha az örnekle oynar, beklemez. Hesap Worker'da olduğu için arayüz donmaz. Orta seviye Android'de elle deneme yine de yapılmalı.
- Görsel uyum: 15.12'de ekranlar `design/screens` ile yan yana karşılaştırıldı (390×844 ve 375×667). Tek sorun masadaki ceza sayacının kuzey levhasıyla çakışmasıydı, düzeltildi (TASARIM "Eğitici mod (M4)", kalan ceza sayacı).

## 9. Aşamalar

| Aşama | İçerik | Bitti sayılır |
|---|---|---|
| M0 | Proje iskeleti, lint, test altyapısı, tasarım belirteçleri, fontlar, PWA | Boş uygulama açılır ve internetsiz yeniden açılır; CI testleri çalışır |
| M1 | Oyun motoru + bütün masa ayarları + testler + simülasyon | KURALLAR §8 testleri yeşil |
| M2 | Masa ekranı (MasaV2), yelpaze el, Kolay yapay zekâ, oynanabilir tam oyun | Baştan sona 20 el oynanır, kaydet/devam çalışır |
| M3 | Orta, Zor, Ekstra zor + inference; rakip başına seviye | AI testleri yeşil, süre bütçesi tutuyor |
| M4 | Eğitici mod: koç, Neden? paneli, kart takibi, destek ayarları, el analizi | Bütün destekler açılıp kapanıyor |
| M5 | Hesaplayıcı + paylaşım görseli + geçmiş | Doğrulama ve sıfır toplam kontrolü çalışıyor |
| M6 | Kart desenleri, ayarlar, kural turu ve bulmacalar, cilalama, erişilebilirlik, yayınlama (GitHub Pages + Oracle) | Kabul ölçütlerinin hepsi; site yayında |
| M7 | Çevrimiçi oyun: arkadaşlarla oda (§11) | Dört cihazla tam oyun; bağlantı kopup dönünce oyun sürer |

## 10. Açık sorular ve kararlar

- **Teknoloji:** PWA (Vite + React). *Karar, 14.12.2026.*
- **Lisans:** MIT. *Karar.*
- **Çevrimiçi oyun:** Olacak; önce çevrimdışı sürüm (M0–M6) tamamlanır, sonra M7. Motor baştan buna uygun yazılır. *Karar.*
- Naturel düzende kontrat sırası: varsayılan KURALLAR §3. *Varsayılan.*
- King yapma: varsayılan kapalı. *Varsayılan.*
- Uygulama adı: "King" (tam ad "King · Rıfkı"). Simge özgün çizim: `apps/web/public/icon.svg`. *Varsayılan.*
- Oracle için alan adı: **açık** (HTTPS için gerekli; kendi alan adı ya da ücretsiz alt alan adı). Kullanıcının Oracle Cloud sunucusu var; alan adı belli değil. *Karar, 15.12.2026:* M6 yayını şimdilik yalnız GitHub Pages (https://ysf-creator1.github.io/king/); Oracle yayını alan adı netleşince (en geç M7, sunucu orada gerekecek).

## 11. Çevrimiçi oyun (M7)

Çevrimdışı modlar (bilgisayara karşı, eğitici, hesap tut) internet olmadan çalışmaya devam eder; çevrimiçi bölüm yalnız bağlantı varken açılır.

- **Arkadaşlarla oda:** "Oda kur" → 6 haneli kod / paylaşılabilir bağlantı. Hesap yok, takma ad yeterli. Kurucu masa kuralları profilini seçer. Boş koltuklara yapay zekâ (seçilen seviyede) oturur.
- **Sunucu yetkilidir:** Oyun durumu (`GameState`) yalnız sunucuda tutulur; her istemciye yalnız kendi `PlayerView`'u gönderilir. Kod açık olsa bile kimse başkasının elini göremez (yapay zekâdaki bilgi sınırının aynısı).
- **Protokol:** WebSocket. İstemci → sunucu: `join`, `selectContract`, `playCard`, `ready`. Sunucu → istemci: `view` (güncel PlayerView + yasal hamleler), `event` (hamle olayı, animasyon için), `error`. Mesajlar şema ile doğrulanır; her hamle `legalCards` ile sunucuda yeniden denetlenir.
- **Bağlantı kopması:** Kopan oyuncunun yerine geçici olarak yapay zekâ oynar (kısa bekleme süresinden sonra); aynı cihazdan dönünce koltuğunu geri alır (oda + koltuk jetonu yerel olarak saklanır).
- **Sıra süresi:** Ayarlanabilir (örn. 30 sn); süre dolarsa yapay zekâ oynar.
- **Sunucu:** Node.js, `apps/server`, aynı `@king/engine` ve `@king/ai` paketlerini kullanır. Oda durumu bellekte (ilk sürüm); kalıcı veri yok. Oracle Always Free sunucusunda, Caddy arkasında (`wss://`).
- **Motor gereksinimleri (M1'den itibaren):** saf ve deterministik `apply(state, action)`; eylemler ve olaylar düz JSON (kartlar `CardId` olarak); `viewFor(state, seat)`.
- İleride: skor tablosu, istatistiklerin cihazlar arası eşitlenmesi.

**Uygulama notları (M7, 15.12.2026):**
- Paketler: `packages/protocol` (mesaj tipleri, şema doğrulaması, koltuk döndürme; yalnız `@king/engine/view` görür, ESLint zorlar), `apps/server` (Node + `ws`), istemci `apps/web/src/online/` ve `screens/online/`.
- Protokol (sürüm 1). İstemci → sunucu: `create` (ad, kurallar, yapay zekâ seviyesi, sıra süresi), `join` (kod, ad), `resume` (kod, jeton), `start`, `selectContract`, `playCard`, `requestRedeal`, `keepHand`, `ready`, `rematch`, `leave`. Sunucu → istemci: `welcome` (koltuk + jeton), `room` (koltuklar, bağlantı durumu, kurucu), `game`, `error`, `closed`.
  - *Karar:* Spec'teki ayrı `view` ve `event` mesajları tek `game` mesajında birleşti (görüş + o güncellemenin olayları + `pending` + `wait` + `timerMs`): görüş ile olaylar hiç ayrı düşmez. `wait` neyin beklendiğini söyler (`turn`, `redeal`, `ready`); yalnız `pending` yetmiyordu (zayıf koz elinde aynı oyuncu hem yeniden dağıtım kararını hem ilk kartı bekleyebilir).
  - Gelen her mesaj `parseClientMessage` ile okunur: en çok 8 KB, bilinmeyen alanlar atılır, masa kuralları motorun `validateRules`'ıyla denetlenir, ad temizlenir (denetim karakterleri yok, en çok 16 karakter). Her hamle sunucuda motorun `apply`'ıyla yeniden denetlenir.
- Gizli bilgi: oyun durumu yalnız sunucudaki `Room` nesnesinde. İstemciye giden tek görüş `viewFor(state, koltuk)`; olaylar dağıtım içermez. Test: `apps/server/test/room.test.ts` her `game` mesajında yalnız kendi elin olduğunu denetler.
- Koltuk döndürme: masa ekranı "ben 0. koltuktayım" varsayar. İstemci görüşü ve olayları `rotateView` ile kaydırır; yasal hamleler, seçim hakları ve yön korunur (`packages/protocol/test/rotate.test.ts`, üç kural düzeninde binlerce an).
- Oda: 6 haneli kod (kriptografik rastgele), 4 koltuk, ilk oturan kurucu. Lobide katılınır; oyun başlamışsa katılınamaz. Kurucu "Oyunu başlat" deyince boş koltuklara seçilen seviyede yapay zekâ oturur. `firstSelector: "manual"` kurallarında ilk seçen kurucudur. Parti bitince kurucu aynı masayla yeni parti açabilir (çıkanların yerine yapay zekâ).
- Zamanlama (`DEFAULT_TIMING`): bot 0,5–1 sn gecikmeyle oynar; tamamlanan el 1,3 sn yerde kalır. Sıra süresi 0/15/30/60 sn (varsayılan 30); dolunca o tek hamleyi yapay zekâ yapar. El özetinde "hazır" beklemesi 30 sn (süre açıksa). Bağlantısı kopan oyuncu 15 sn sonra "uzakta" sayılır, yerine yapay zekâ oynar; jetonla dönünce koltuğu ve sırası geri gelir. Bağlı kimse kalmayınca oyun durur, oda 10 dk sonra kapanır. "Odadan çık" kesindir: jeton geçersizleşir.
- Yapay zekâ sunucuda iş parçacığı havuzunda (`botPool.ts`): Ekstra zor bir kararda ~800 ms hesaplar, ana iş parçacığı diğer odaları bekletmez. İş parçacığı hata verirse karar Kolay seviyeyle verilir.
- Güvenlik: Origin denetimi (`ALLOWED_ORIGINS`), bağlantı başına hız sınırı (30 mesajlık kova, saniyede 10), ölü bağlantılar 20 sn'lik pingle ayıklanır, en çok 500 oda / 2000 bağlantı.
- Çevrimiçi masada eğitici destekler (koç, kart takibi, geri al) yok: arkadaşlara karşı adil değil. Yasal olmayan kartlar her zaman soluk (kural yardımı). Çevrimiçi partiler İstatistik'e yazılmaz.
- İstemci: bağlantı koparsa 0,5 → 8 sn aralıklarla yeniden bağlanır ve `resume` gönderir. Oda + jeton `king.online`'da (6 saat): sayfa yenilense ya da uygulama kapansa da ana menüdeki "Çevrimiçi odaya dön" kartıyla aynı koltuğa dönülür. Davet bağlantısı `…/?oda=123456`.
- Sunucu adresi derlemede `VITE_KING_SERVER` ile verilir (Pages: depo değişkeni `KING_SERVER_URL`); yoksa çevrimiçi bölüm "sunucu ayarlı değil" der. Çevrimdışı bölümler hiçbir WebSocket açmaz (`e2e/offline.spec.ts` denetler).
- Kabul ölçütü testleri: `apps/server/test/server.test.ts` gerçek soketlerle dört istemci tam parti oynar; bir oyuncu kısa kopup döner, biri uzun kopar (yerine yapay zekâ oynar) ve döner; toplamlar `expectedTotal`'a eşit. Tarayıcıda: `e2e/online.spec.ts` (iki cihaz, sayfa yenileyip dönme, çıkış).

## 12. Yayınlama

- **GitHub:** açık kaynak repo, MIT. CI her gönderimde lint, tip denetimi, birim testleri ve çevrimdışı uçtan uca testi çalıştırır.
- **GitHub Pages:** `BASE_PATH=/<repo-adı>/` ile derlenir; GitHub Actions ile otomatik yayın.
- **Oracle Cloud:** Always Free sanal sunucu, Caddy (otomatik HTTPS). Statik dosyalar `/var/www/king`. 80/443 portları hem OCI güvenlik listesinden hem sunucudaki iptables'tan açılmalı. Yayın: GitHub Actions → rsync (SSH anahtarı repo gizli anahtarı olarak). Adım adım: `deploy/README.md` (Caddyfile, systemd hizmeti, `.github/workflows/deploy.yml`).
- **HTTPS şart:** Service worker (çevrimdışı) ve "Ana ekrana ekle" yalnız HTTPS'te çalışır; bu yüzden alan adı gerekir.

### Lobi: çevrimiçi oyuncular ve teklifler (15.12.2026, kullanıcı isteği)
- Ana menüde "● N çevrimiçi" (dokununca liste). Lobi bağlantısı oyun odasından ayrı bir WebSocket'tir (`packages/protocol/src/lobby.ts`, `apps/server/src/lobby.ts`, istemci `apps/web/src/online/lobby.ts` + `lobbyLink.ts`).
- Kimlik: cihazda 128 bitlik anahtar (`king.lobby.secret`); sunucu bundan 5 haneli oyuncu kodunu türetir (sha256). Kod sunucu yeniden başlasa da değişmez, anahtarı bilmeyen o kodla görünemez. Ad yoksa "Oyuncu-48213" görünür. Aynı anahtar ikinci kez bağlanırsa eskisi düşer.
- Durum: boşta / odada bekliyor / oyunda. Oyundakine teklif gönderilmez.
- Teklif = gönderenin oturduğu odaya çağrı; sunucu koltuk jetonuyla gönderenin o odada olduğunu ve boş koltuk kaldığını doğrular. Odada değilsen oda kendiliğinden kurulur (seçili masa kuralları, Orta yapay zekâ, 30 sn). Teklif 45 sn'de düşer; en çok 3 bekleyen teklif. Kabul eden odaya katılır (lobideki kendi odasından çıkar).
- Gizlilik: Ayarlar → "Çevrimiçi görün" (varsayılan açık); kapalıyken lobiye hiç bağlanılmaz. İnternetsizken denenmez.
- Gelecek (kullanıcının planı): bütün kahvehane oyunları tek uygulamada (pişti, batak, 3-5-8, okey, 101, perişan, tavla). Lobi bu yüzden oyun türünden bağımsız (`GAME_KINDS`).
