# Tasarım rehberi

Ekran görüntüleri: `design/screens/`. Kaynak dosyalar (renk, boyut, metin değerlerini birebir okumak için): `design/source/*.dc.html`. Bu kaynak dosyalar tasarım aracının biçimidir; **kod olarak kopyalama**, değerleri referans al.

> **Oyun masası için tek referans `MasaV2*` ekranlarıdır** (03–06). `99-eski-masa-v1-kullanma.png` ilk taslaktır, yalnız fikir vermesi için duruyor.

## 1. Ekranlar

| # | Görsel | Ekran | Notlar |
|---|---|---|---|
| 01 | `01-ana-menu.png` | Ana menü (eski: Oyunhane'den önce; güncel hâli en altta) | Devam et kartı, 3 mod, Kurallar / İstatistik / Başarımlar |
| 02 | `02-yeni-oyun-zorluk.png` | Yeni oyun | Seçim düzeni, zorluk (4 seviye), masa kuralları ve eğitici destekler kısayolu |
| 03 | `03-masa-sade.png` | Oyun masası, sade | Varsayılan görünüm. Ek bilgi yok. |
| 04 | `04-masa-koc-onerisi.png` | Koç açık | Önerilen kart yükselir + parlar; tek satırlık balon "Öneri: ♠10 · Neden?" |
| 05 | `05-masa-neden-aciklamasi.png` | Neden? alt paneli | Gerekçeler, seçeneklerin derecesi, "♠10’u oyna" / "Kendim seçeyim" |
| 06 | `06-masa-kart-takibi.png` | Kart takibi alt paneli | 4×13 kart, "çıkan soluk / canlı", senin elin altın çizgi, çıkarımlar |
| 07 | `07-egitici-mod-ayarlari.png` | Eğitici mod | Seviye, çalışma türü, 7 destek, öneri zamanlaması |
| 08 | `08-kart-desenleri.png` | Kart desenleri | 5 deste, büyük köşe rakamları |
| 09 | `09-masa-kurallari.png` | Masa kuralları | Kaydırmalı; bütün ayarlar `docs/KURALLAR.md` ile birebir |
| 10 | `10-hesaplayici.png` | Hesaplayıcı | El girişi, doğrulama, haklar, tablo |
| 11 | `11-paylasim-gorseli.png` | Paylaşım görseli | 1080×1350 (4:5) PNG, 3 tema |

Tasarımda olmayan ama yapılacak ekranlar (aynı dille tasarla): kontrat seçimi (sıra sende seçerken), el sonu özeti, oyun sonu, oyuncu profil kartı (plakaya dokununca: zorluk, puan, bilinen eksik renkler), ayarlar menüsü, istatistik.

## 2. Tasarım belirteçleri (tokens)

```json
{
  "color": {
    "felt": "#0E3B2E", "feltLight": "#1C6049", "feltMid": "#11463A", "feltDeep": "#0A2E23",
    "panel": "#134736", "plateBg": "rgba(0,0,0,0.30)",
    "cream": "#F6F1E4", "cardFace": "#FBF8EF",
    "text": "#F3EFE4", "textMuted": "#A9C2B5", "textOnCream": "#1C1C1C", "textOnCreamMuted": "#5B5B52",
    "accent": "#E8B43C", "onAccent": "#1B1405",
    "suitRed": "#C0303A", "suitBlack": "#1C1C1C", "suitRedOnDark": "#F08A92",
    "positive": "#8FE0B0", "negative": "#F29299",
    "positiveOnCream": "#1E7A4C", "negativeOnCream": "#B02A35",
    "trackerPlayed": "#24463A", "trackerPlayedText": "#7E9A8D"
  },
  "font": { "display": "Fraunces (600, 800)", "body": "Inter (400–700)" },
  "radius": { "card": 9, "chip": 999, "panel": 14, "sheet": 22, "button": 12 },
  "touchTarget": 44,
  "feltBackground": "radial-gradient(ellipse 120% 70% at 50% 38%, #1C6049 0%, #11463A 55%, #0A2E23 100%)"
}
```

> **Uygulama notu (M0):** `negative` tasarımda `#F08A92` idi. Panel (`#134736`) üzerinde kontrastı 4,42:1 kaldığı için (ölçüt ≥ 4,5:1) `#F29299` yapıldı (4,72:1). `suitRedOnDark` değişmedi. `textMuted` doğrudan en açık çuha tonunda (`#1C6049`, masa ortası) 3,93:1 verir; soluk metin masada her zaman plaka zemini üstünde kullanılmalı. Kontrast çiftleri `apps/web/src/theme/tokens.test.ts` içinde test edilir.

Fontlar uygulamaya gömülsün (çevrimdışı). Fraunces ve Inter Türkçe karakterleri destekler; ikisi de SIL OFL lisanslı.

## 3. Oyun masası düzeni (MasaV2)

Ekran 390×844 referans; diğer boyutlar orantılı.

- **Üst sol:** kontrat çipi (renk simgesi + "Kupa Almaz" + "El 7/20 · 2. tur"). Dokununca kısa kural özeti.
- **Üst sağ:** menü (☰): ayarlar, kurallar, oyunu bırak.
- **Rakip plakaları:** üstte yatay, solda ve sağda dikey. Yalnız ad, toplam puan ve bu elde alınan el sayısı. Zorluk ve ayrıntı plakaya dokununca açılır.
- **Orta:** yerdeki kartlar, atan oyuncuya doğru hafif kaymış ve döndürülmüş.
- **Alt orta:** senin plakan. Sıra sendeyse mavi halka + üstünde üçgen + "Sıra sende" (24.12.2026: altın halka ahşabın altın kenarından ayrılmıyordu; sıra rengi `color.turn`, bütün oyunlarda aynı. Istakalı oyunlarda ıstaka da bu renkle çerçevelenir).
- **Alt sol:** Kart takibi düğmesi; rozet çıkan kart sayısı.
- **Alt sağ:** Koç (ampul) düğmesi; açıkken altın dolgu.
- **El:** iki sıralı yelpaze (aşağıda).

### Yelpaze el algoritması

- 7 kart ve altı: tek sıra. 8–13 kart: iki sıra (arka sıra ⌈n/2⌉, ön sıra ⌊n/2⌋).
- Kart 78×112. Sıra içinde yatay adım 50 px; ön sıra yarım adım (25 px) kaydırılmış.
- Her kart için `k = i − (n−1)/2`: dönüş `k × 3.5°`, dikey yay `k² × 2.2 px` aşağı.
- Sıralama: renklere göre gruplu ve siyah-kırmızı sırayla (♠ ♥ ♣ ♦), renk içinde büyükten küçüğe. Ayarda değiştirilebilir.
- Oynanamaz kartlar: `brightness(0.6) saturate(0.6)` ile kararır, dokunulunca kısa titreşim + "Renk izlemek zorundasın" ipucu.
- Önerilen kart: 26 px yukarı, `0 0 0 3px #E8B43C` + altın parıltı.
- Oynamak için: kartı yukarı sürükle **ya da** dokun-seç, sonra tekrar dokun. (İkisi de; ayarda "tek dokunuşla oyna".)

### Uygulama notları (M2, 14.12.2026)

- **Koltuklar:** İnsan her zaman 0. koltukta (alt). 1. koltuk sağda, 2. üstte, 3. solda. `ccw` yönünde sıradaki oyuncu sağdaki, `cw` yönünde soldaki olur.
- **Plakalar:** Sırası gelen ya da kontrat seçen rakibin plakasında mavi halka ve üstünde yarı saydam üçgen. Bir el alınınca puan değişimi plakada kısa süre görünür (−30, +50).
- **Çay bardağı** (30.12.2026, kullanıcı seçimi): kart oyunlarında eli başlatanın plakasında, sağ alt köşede, el bitene kadar durur (`components/TeaGlass.tsx`). King'de kontratı seçen; Batak ve Gömmeli'de ihaleyi alan (ihale sürerken ilk konuşan); 3-5-8'de 8'lik; Pişti, Pis Yedili ve Papaz Kimde'de ilk oynayan.
- **Kontrat seçimi:** Sıra sendeyse orta alanda bir panel açılır; el görünür kalır. Seçilemeyen kontratlar üstü çizili, nedeni yazılı ("2/2 oynandı", "Ceza hakkın bitti", "İlk 1 el ceza"). Koz seçilince renk satırı çıkar; varsayılan renk elde en uzun renk, her rengin yanında elindeki kart sayısı yazar.
- **Yeniden dağıtım:** İnsan isteyebiliyorsa ("Yeniden dağıt" / "Böyle oyna") karar verene kadar botlar oynamaz.
- **El toplama:** Dördüncü kart atılınca el yerde kalır (normal hızda 1 sn), sonra kazanana doğru toplanır. Bu sırada kimse oynamaz.
- **El sonu özeti** alt panelde: bu elin ve toplam puanlar, alınan ceza kartları, erken bitiş notu, "Sonraki el". **Oyun sonu** aynı panelde sıralama, kazanan ve sıfır toplam kontrolü.
- **Kart takibi** ve **Koç** düğmeleri yerinde duruyor; dokununca "eğitici modla gelecek" ipucu verir (M4).
- **Oyun hızı** (`king.settings` → `speed`: normal / fast / instant) ve **tek dokunuşla oyna** (`oneTapPlay`) şimdilik yalnız localStorage'dan okunur; ayarlar ekranı M6'da.
- **Kayıt:** Oyun her hamlede kaydedilir (SPEC §2'deki karar notu). Oyun bitince ya da "Oyunu bırak" ile kayıt silinir.

### Yeni oyun: rakip seviyeleri (M3, 14.12.2026)

- Ana listedeki seviye üç rakibi birden ayarlar. Altındaki "Rakipleri ayrı ayrı ayarla" bölümü açılınca her rakip (Ayşe sağda, Mert karşıda, Zeynep solda) için dört seçenekli küçük bir seçici çıkar (Kolay · Orta · Zor · Ekstra).
- Seviyeler karışıksa ana listede hiçbiri seçili görünmez. Bölüm kapalıyken altında "Rakipler farklı seviyelerde." yazar.
- Rakip adları sözlükte (`players.opponents`).

## 4. Kart desenleri (5 deste)

CSS değerleri `design/source/KartDesenleri.dc.html` içinde. Uygulamada SVG ya da görsel varlık olarak üret.

| Deste | Arka yüz | Ön yüz |
|---|---|---|
| Sade | Düz yeşil, beyaz iç çerçeve | Beyaz, Inter |
| Klasik | Kırmızı ince çapraz çizgi, beyaz çerçeve | Krem, Fraunces |
| Geometrik | Lacivert–altın baklava | Solda altın şerit, Inter 800, siyah yerine lacivert |
| Çini | Lacivert zemin, turkuaz ve krem nokta, turkuaz bordür | Krem, ince turkuaz bordür, Fraunces |
| Tezhip | Bordo, altın çift çerçeve, ortada madalyon | Fildişi, ince altın çerçeve, Fraunces italik |

"Büyük köşe rakamları" bütün destelerde köşe rakamını ≈%30 büyütür. Resimli papaz/kız/vale çizimleri **özgün** olmalı (başka uygulamaların kart çizimlerini kullanma). İlk sürümde büyük renk simgesi yeterli.

## 5. UX ilkeleri (kontrol listesi)

- En önemli şey en büyük: kartlar. Plakalar ve düğmeler yarı saydam, ikinci planda.
- Gerektiğinde açılma: koç, kart takibi, gerekçe, oyuncu ayrıntısı alt panel ya da balon olarak açılır; varsayılan ekranda yok.
- Başparmak bölgesi: sık kullanılan düğmeler alt yarıda, en az 44×44 pt.
- Hataya izin verme: kurala aykırı kart oynanamaz; kararır ve nedenini söyler.
- Renk tek başına bilgi taşımasın: soluk + konum, rozet + sayı, derece + yazı.
- Kontrast: metin ≥ 4.5:1.
- Ekran okuyucu: her kart "Maça 10" gibi okunur; oynanamazsa "bu elde oynanamaz" eklenir.
- Animasyon: kart atma 180–250 ms, el toplama 300 ms; "Hareketi azalt" ayarına uy.
- Geri bildirim: el alındığında kısa vurgulama; ceza alındığında plakada kısa kırmızı sayı (−30).
- Dikey ekran öncelikli; yatay ekran sonraki aşama.

### Eğitici mod (M4, 15.12.2026)

- **Ayarlar** bütün oyunlar için tektir (`king.training`); ana menü "Eğitici mod", Yeni oyun "Eğitici destekler ›" ve masa menüsü aynı ekranı açar. Masadan açılınca oyun bekler, geri dönünce sürer.
- **Varsayılan seviye Başlangıç** (tasarım 02'deki "Açık · 5 destek"): öneri, soluklaştırma, kart takibi, renk bitti, ceza sayacı açık; hamle değerlendirmesi ve geri al kapalı (tasarım 07). Gelişen: öneri Sorunca, hamle değerlendirmesi açık. Usta: yalnız kart takibi, öneri El bitince. Bir destek elle değişince hiçbir seviye seçili görünmez, altında "Destekleri kendin seçtin." yazar.
- **Bütün destekler kapalıysa** eğitici mod kapalı sayılır: koç hesaplanmaz, el analizi düğmesi çıkmaz. Soluklaştırma da bir destek olduğu için kapanabilir; kapalıyken kurala aykırı kart yine oynanamaz, yalnız görünüm değişir.
- **Çalışma türü:** Rehberli oyun ve El analizi seçilebilir (El analizi seçiliyse analiz paneli her el sonunda kendiliğinden açılır). Kural turu ve Bulmacalar kendi ekranlarını açar (M6).
- **Koç düğmesi** öneri desteği açık ve zamanlama Hemen/Sorunca iken altın dolgulu. Sorunca modunda öneri düğmeye basınca gelir; balon açıkken düğme Neden? panelini açar. Kapalıyken ya da El bitince modunda dokununca nedenini söyler.
- **Öneri balonu** denetim satırının üstünde: "Öneri: ♠10" + ilk gerekçe + Neden?. Önerilen kart 26 px yükselir, altın halka. "Kendim seçeyim" o an için öneriyi kapatır.
- **Kontrat önerisi** seçim panelinin üstünde altın çerçeveli kutu: öneri + gerekçe + "Bunu seç".
- **Kart takibi** düğmesinin rozeti yalnız destek açıkken görünür; panelde çıkarımlar her zaman listelenir. Renk bitti göstergesi rakip plakasında çizili renk simgeleridir.
- **Kalan ceza sayacı** kontrat çipinin altında küçük hap ("9 kupa (ceza) duruyor", "8 el kaldı", "Dışarıda 5 koz"). *M6 görsel denetimi (15.12):* Hap ekran genişliğinin yarısından 92 px dar tutulur (`max-width: calc(50% - 92px)`), gerekirse iki satıra iner; tek satırken ortadaki kuzey levhasıyla üst üste biniyordu. Levhanın altına taşımak denendi: 375×667 ekranda yerdeki kartların arkasında kaldı.
- **Hamle değerlendirmesi** 2,5 sn görünen kısa bildirim: "İyi hamle", "Riskli hamle · ♠10 daha iyiydi". Tasarımdaki "Hata" yerine Neden? panelindeki dört derece kullanılır (En iyi · İyi · Zayıf · Riskli).
- **Geri al** sağda, koç düğmesinin üstünde. İnsanın son kartını ve ardından oynanan bot kartlarını geri alır; el bitince geri alınamaz.
- **Renkler:** `trackerPlayedText` #7E9A8D → #9AB5A8 (çıkan kart zemininde 3.4:1 kalıyordu). Krem panelde "İyi" ve başlıklar için `warningOnCream` #7A5600 eklendi. "En iyi" etiketi açık yeşil zeminde 4.5:1'in altına düştüğü için zeminsiz, çerçeveli.
- Metin içindeki kartlar ve renkler SVG simgeyle gösterilir (`components/RichText.tsx`); ekran okuyucu "Maça 10" okur.

### Hesaplayıcı ve paylaşım görseli (M5, 15.12.2026)

- Ekranlar: Hesap tut listesi (yeni hesap, geçmiş, dışa/içe aktar) → kurulum (oturum adı, 4 oyuncu, seçim düzeni, ilk seçen) → el girişi (tasarım 10). Kurulum son hesabın oyuncularını önerir; oturum adı varsayılanı "{gün} King gecesi".
- El girişi: "Seçen: Deniz" altı noktalı; dokununca seçen değiştirilir. Oyuncu kartında seçenin altın çerçevesi. Kilitli çipler kesik kenarlı; sınırı dolan üstü çizili, diğer nedenler (hak bitti, ilk el ceza) çiplerin altında tek satır. Çipler 34 px görünür, dokunma alanı 44 px. −/+ düğmeleri tasarımdaki 36 yerine 44 px (M6 erişilebilirlik denetimi).
- Tablo son 6 eli gösterir ("Önceki n eli göster ›"); satıra dokununca el giriş kartında düzenlenir (satır altın zeminli). "Geri al" tablonun altında sağda. Kayıt sonrası kısa bildirim ("El 11 kaydedildi.").
- Oyun bitince giriş kartının yerine krem "Oyun bitti" kartı: kazanan, sıfır toplam kontrolü, "Görsel olarak paylaş", "Aynı oyuncularla yeni hesap".
- Paylaşım görseli renkleri `tokens.ts` → `shareThemes`. Krem temada `positive` #1E7A4C → #1B7246 (krem panelde 4,2:1 kalıyordu), Çuha yeşilinde `negative` #F29299 (masa ile aynı). Kontrast `tokens.test.ts` içinde.
- Görselde renk simgeleri ve ✓ çizimle (path) yapılır; gömülü fontlarda yok.

### Ayarlar, kart desenleri, masa kuralları, kural turu (M6, 15.12.2026)

- **Ayarlar** (tasarımda yoktu; 07–09 diliyle): Görünüm (kart desenleri, büyük köşe rakamları), Elin (renk sırası ♠♥♣♦ / ♥♠♦♣, büyükten/küçükten, oynama biçimi), Oyun (hız, ses, titreşim, hareketi azalt), Diğer (masa kuralları, eğitici mod). Ana menüdeki dişliden ve masadaki menüden açılır; geri düğmesi geldiği ekrana döner.
- **Kart desenleri:** 5 deste `theme/decks.ts` içinde; seçili deste `--deck-*` CSS değişkenlerine yazılır, bütün kart yüzleri ve arkaları bunları kullanır. **Varsayılan Klasik** (masa ekranlarındaki kartlar bu desteydi); Klasik'in yüzü masa tasarımındaki `cardFace` (#FBF8EF), tasarım 08'deki #F6F1E4 değil. Geometrik'te şerit yüzünden içerik 5 px sağa kayar. Her destenin kırmızı/siyah rengi yüz zeminine karşı ≥ 4.5:1 (`tokens.test.ts`). Seçim "Desteyi uygula" ile kaydedilir; geri dönmek seçimi atar. Büyük köşe rakamları ×1.3.
- **Oynama biçimi:** Dokun-seç (varsayılan), Tek dokunuş, Sürükle. "Sürükle"de dokunuş kartı yalnız yükseltir; klavye ve ekran okuyucu yine dokun-seç ile oynar.
- **Ses** Web Audio ile üretilir (dosya yok): kart düşer, el toplanır, ceza (sana yazıldıysa), sıra sende. iOS'ta sessiz düğmesine uyulur. **Titreşim** oynanamaz kartta ve sana ceza yazılınca; iOS Safari desteklemez. **Hareketi azalt** `html[data-reduce-motion]` ile animasyonları kısaltır (işletim sisteminin ayarı da geçerli).
- **Masa kuralları** (tasarım 09): önce profil listesi (seçili profil yeni oyunda ve yeni hesapta kullanılır), sonra düzenleme. Tasarımdaki "İlk el ceza oynanır" anahtarı yerine "İlk eller ceza oynanır: Yok / 1–5 el" (KURALLAR §3: bazı masalar 5 kullanır). Tasarımda olmayan satırlar: Oyun yönü, İlk seçen, Yükseltme ne zaman (yalnız yükseltme açıkken). Tasarımdaki "Rıfkı ilk fırsatta atılır" satırı motorun `mustDropPenaltyWhenBeaten` ayarıdır ve Kız/Erkek/Rıfkı'nın üçünü kapsar: adı "Ceza kartı tutulamaz" yapıldı. Puan kutularında işaret sabit (iOS sayı klavyesinde eksi yok), yalnız sayı yazılır. "Toplam" kutusu parti sonu toplamını hesaplar; aynı ceza 2'den fazla seçilebiliyorsa "değişir".
- Uzun, kaydırılan ekranlarda alt paneller (`Sheet fixed`) ekrana sabitlenir ve gövdeye taşınır; yoksa sayfanın başında açılıp görünmez kalıyordu. Hesaplayıcı panelleri de böyle.
- **Kural turu ve bulmacalar:** küçük masa sahnesi (yerdeki kartlar `TrickArea`, koltuk etiketleri, kontrat çipi) + yelpaze el. Oynanamaz karta dokununca masadaki gibi nedeni yazılır. Ders adımında yanlış ama yasal kart açıklamayla geri çevrilir; doğru karttan sonra "Devam" açılır. Bulmacada derece: En iyi (yeşil), İyi (altın), Hata (kırmızı); en iyi kart ve açıklama gösterilir, ilerlemede en iyi sonuç kalır. Ana menüdeki "Kurallar" kural turunu açar.

### Arkadaşlarla oyna (M7, 15.12.2026)

Tasarım görseli yok; ayar ekranlarının dili (Form bileşenleri, altın bölüm başlıkları) kullanıldı.
- Ana menü: dördüncü kart "Arkadaşlarla oyna" (iki kişi simgesi). Kayıtlı çevrimiçi oda varsa "Kaldığın yerden devam et" kartının altında aynı biçimde "Çevrimiçi odaya dön".
- Giriş: takma ad, "Odaya katıl" (6 haneli kod + Katıl), "Oda kur" (masa kuralları profili, boş koltuklara yapay zekâ seviyesi, sıra süresi). Altta gizlilik notu.
- Lobi: büyük altın oda kodu (Fraunces), "Davet et" (paylaş menüsü; yoksa bağlantı panoya), dört koltuk (ad, "sen", "Kurucu", bağlantı notu; boş koltukta "yapay zekâ (seviye) oturacak"), kurucuda "Oyunu başlat · n oyuncu + m yapay zekâ".
- Masa: aynı MasaV2. Oyuncu hep altta (görüş döndürülür). Yapay zekâ koltuklarının adı koltuğa göre ("Can · YZ"). Plakada bağlantı notu ("Bağlantı koptu", "Yapay zekâ oynuyor", `--color-negative`) ve sıra süresi rozeti (altın; son 5 sn kırmızı). Koç ve kart takibi düğmelerinin yerinde boşluk. El özetinde "hazır" denince düğme yerine "Diğer oyuncular bekleniyor (n)". Bağlantı koparsa üstte "yeniden bağlanılıyor" şeridi.

### İstatistik ve erişilebilirlik (M6 adım 4, 15.12.2026)

- **İstatistik** (tasarımda yoktu; ayar ekranlarının diliyle): 6 kutu (oyun, birincilik ve yüzdesi, ortalama sıra, ortalama puan, en iyi/en kötü puan, en uzun seri ya da King sayısı), bitirme sırası çubukları (1. altın), rakip seviyesine göre birincilik (masadaki en güçlü rakip), kontratlara göre el başına ortalama puan ve "Sen seçtin" satırı, son 10 oyun (sıra rozeti; "Eğitici", "King" etiketleri), "İstatistiği sıfırla" (onay paneli). Oyun yoksa boş durum ve "Oyna".
- Yalnız bilgisayara karşı **biten** oyunlar sayılır (bırakılan oyun sayılmaz). Eşit puanla birincilik kazanılmış sayılır; King yapan puanı düşük olsa da birinci. Eğitici destekler oyun bittiği anda açıksa oyun "Eğitici" işaretlenir. Kayıt `king.stats` (localStorage, en çok 300 oyun), kod `game/stats.ts`.
- **Başarımlar:** kullanıcı kararı (15.12.2026) sonraya bırakıldı; Oyunhane menüsüyle birlikte pasif düğme de kaldırıldı.
- **Erişilebilirlik denetimi:** `e2e/a11y.spec.ts` her ekranı axe-core (WCAG 2.1 A/AA) ile tarar ve dokunma alanlarını ölçer (≥ 44 × 44 px; etkin alan: öğe, içinde durduğu `<label>` ya da mutlak konumlu `::before/::after`). Yelpazedeki kartlar (`data-fan`) üst üste bindiği için ölçülmez. Düzeltilenler: Hesaplayıcı'da −/+ 44 px, "Seçen" ve oturum adı düğmelerine dolgu + eksi kenar boşluğu (yerleşim değişmeden 44 px), oyuncu kartlarının erişilebilir adı görünen metinle aynı (WCAG 2.5.3), "Başarımlar" düğmesinin adı görünen metin.

### Kart yüzü ve hız (15.12.2026, kullanıcı geri bildirimi)
- Kart 78×112 → **70×100** (`--card-w/--card-h` global.css, `CARD_W/CARD_H` fan.ts; yelpaze adımı 46, ön sıra 23/80). Sayı + renk **iki köşede** (alttaki 180° döndürülmüş, sayısı CSS `::before` ile çizilir: erişilebilir adda "Q" bir kez geçer), ortada 30 px renk simgesi.
- Normal hız: bot hamlesi 850–1150 ms (≈ 1 sn), el yerde 1300 ms; sunucuda da aynı (`DEFAULT_TIMING`). Atılan kart 420 ms'lik yumuşak hareketle oyuncudan masaya gelir.
- Lobi ekranları: ana menüde çevrimiçi sayısı (bağlı değilken "İnternetsiz oynanır" rozeti), "Çevrimiçi oyuncular" paneli (ad düzenleme, durum noktası, Teklif et / Geri al), gelen teklif her ekranın üstünde krem kart (Hayır / Kabul et, ses + titreşim), lobide "Çevrimiçi oyuncuları çağır".

### Oyunhane menüsü (17.12.2026)

İlkeler `docs/OYUNHANE.md`'de. Eski ana menü (01) yerine üç katman: ana ekran → bölüm → oyun sayfası.
- **Ana ekran** (`screens/MainMenu.tsx`): solda ad; sağda çevrimiçi sayısı (bağlı değilken görünmez) ve ayarlar. Altın "Devam et" satırı yalnız yarım oyun ya da açık oda varsa. Üç büyük bölüm kartı: solda ad, sağda ikondan kesit (sol kenarı bölüm renginde erir). Renkler: `sectionCards` çuha yeşili, `sectionTiles` bordo, `sectionTavla` ahşap. Hazır oyunu olmayan bölümde "Yakında".
- **Bölüm** (`screens/games/SectionScreen.tsx`): oynanabilen oyunlar geniş ve renkli; hazırlananlar altta "Yakında" başlığıyla iki sütun, kesik kenarlı, yalnız resmi soluk (yazı okunur), dokunulmaz. Oyun simgeleri `components/GameEmblem.tsx` (kart, okey taşı, tavla tahtası). Liste `games/catalog.ts`.
- **Oyun sayfası** (`screens/games/GamePage.tsx`, bütün oyunlarda aynı şablon): tek ana düğme. Yarım oyun yoksa "Oyna" son seviyeyle hemen başlar (`king.levels`), varsa "Devam et" ve altında "Yeni oyun" (önce uyarı). Sonra "Arkadaşlarla oyna" ve simgeli küçük düğmeler: Kurallar, Masa ayarları, King'de ayrıca Eğitici mod, Hesap tut, Bulmacalar, İstatistik.
- **Oyun türü Oyna'nın üstünde** (kullanıcı kararı, 25.12.2026): Batak (Tekli/Eşli/Koz maça), 101 ve Perişan (Tekli/Eşli) türünü "Oyna"nın üstünde seçtirir (`TYPE_FIELDS`, `GameSettings.tsx`); son seçim hatırlanır, giriş yine tek dokunuş. Öbür kurallar Masa ayarları'nda.
- **Skor tablosu** (`screens/tables/Scoreboard.tsx`, King dahil; kullanıcı kararı, 25.12.2026): dik telefonda ve bilgisayarda açık tablo, yatay telefonda kürsü ikonu, 101'de hep ikon. Yer kalmayan masada tablo kendiliğinden ikona döner. Dokununca saydam puan durumu açılır. Yeni oyunda örtülmemesi gereken tahtaya `data-solid` koy.
- **Geri tuşu** (`nav/`): açık panel → önceki ekran → ana ekranda uygulamadan çıkış. Uygulama içi derinlik tarayıcı geçmişinde aynı sayıda kayıttır. Yeni bir panel `Sheet` ile yapılırsa kendiliğinden katılır; ekranın iç adımı için `useBackLayer`.
- **Yeni sürüm** (`pwa/update.ts`): ana ekranda boş dururken kendiliğinden yüklenir, oyun sırasında asla.
- Yardımcı metin en az 13 px; yeni ekranlarda dokunma alanı en az 48 px.
- **Davet kutusu** (`screens/online/Presence.tsx`): sağ üstte mektup simgesi, üstünde kırmızı sayı. Kutuda her davet bir kart: ad, "King · 9 dk kaldı", Hayır / Kabul et. Boşta iken yeni davet bir kez üstte krem kart olarak çıkar ("Sonra bak" ya da 20 sn sonra kutuya iner). Masada yalnız simge görünür, o da davet varken.
- **Durum noktası:** yeşil "Müsait", kırmızı "Meşgul"; yazı hep yanında durur, renk tek başına anlam taşımaz.

### Yeni oyunların masası (17.12.2026)

- **Çerçeve** (`screens/tables/ModuleTable.tsx`): solda oyun adı ve el numarası, sağda davet (yalnız varsa) ve menü; ortada oyunun tahtası; altta oyuncunun satırı (plaka + "Sıra sende: …"), en altta tek ana düğme ve küçük yardımcılar. El özeti ve oyun sonu aynı panel.
- **Taş** (`Tile.tsx`): renk + şekil birlikte (sarı daire, mavi baklava, siyah üçgen, kırmızı kalp). Okey sarı zeminli ve yıldızlı; sahte okey yıldız + okeyin sayısı. Yazı taşın genişliğine göre ölçeklenir.
- **Istaka** (`Rack.tsx`): 2×10 yuva. Dokun-seç ya da sürükle; arada boşluk = ayrı grup. "Seri diz" / "Çift diz". Oyuncunun dizilişi korunur.
- **Yazı boyutu** (Ayarlar): Normal, Büyük, Çok büyük. Ekranlar `--text-zoom`, masadaki yazılar `--table-text` ile büyür.
