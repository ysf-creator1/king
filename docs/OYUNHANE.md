# Oyunhane: King'den kahvehane oyunları uygulamasına

## Neden

King (Rıfkı) uygulaması bitti ve yayında. Kullanıcının asıl hayali, bütün kahvehane oyunlarının tek uygulamada olması ve insanların birbirini istediği oyuna çağırabilmesi. Ad **Oyunhane** (kesin, 18.12.2026). İkon, kullanıcının gönderdiği resim (kuşbakışı okey ve tavla masaları, kartlar).

**Kullanıcı kararları (17.12.2026)**
- Sıra: en çok oynananlar önce: Okey, 101, Batak, Tavla. Ardından kalanlar. Hazır olmayan oyun menüde soluk, "Yakında".
- Testleri geçen her aşama sormadan commit, push ve yayın (yalnız bu proje).
- Perişan (21.12.2026): Okey gibi, ceza usulü puan; tekli ya da eşli. Kurallar `docs/kurallar/perisan.md`.
- Ortak parçalar (21.12.2026): serbest sayı ayarı (`RuleField` `kind: "number"`, `NumberRow`); çevrimiçi lobide boş koltuğa geçme (`sit` iletisi, `GameModule.partnered` ile "Eşin / Rakip" etiketi).
- Altı yeni oyun ve dört bölüm (23.12.2026): Dama, Kastet, Domino, Satranç ve iki kelime oyunu; "Tavla" bölümü "Tahta oyunları" oldu, "Kelime oyunları" eklendi. Kastet kuralları kullanıcının verdiği kaynaktan (`docs/kurallar/kastet.md`). Ayrıntı aşağıda, "Altı yeni oyun".
- Üç farklı karakterde test oyuncusu uygulamayı dener, bulguları düzeltilir.

**Oyun listesi**
- Kart: King ✓, Batak, Gömmeli Batak (3 kişi), Pişti, Pis Yedili, Papaz Kimde, 3-5-8
- Taş: Okey, 101, Perişan, Domino, Kastet
- Tahta: Tavla, Turnuva tavlası, Dama, Satranç (Kız tavlası 26.12.2026'dan beri pasif: kodu durur, listelerde görünmez; `catalog.ts` → `passive`)
- Kelime: Kelime Dizmece, Kelime Yarışı, Word Race (İngilizce, 26.12.2026)

**Bugünkü durum:** Lobi ve davet oyundan bağımsız (`packages/protocol/src/lobby.ts`, `apps/server/src/lobby.ts`). Motor, yapay zekâ, oda (`apps/server/src/room.ts`), web deposu ve masa King'e özel.

## Tasarım ilkeleri (her ekranda geçerli)

- Ekran başına tek ana düğme. Ana ekranda dört büyük bölüm. Açıklama en çok bir satır; ayrıntı "Kurallar" ve "Ayarlar" içinde.
- Her oyuna en çok 3 dokunuş: bölüm → oyun → Oyna.
- Metin ≥ 16 px, yardımcı metin ≥ 13 px, dokunma alanı ≥ 48 px, kontrast ≥ 4.5:1. Telefonda büyütülmüş yazıyla da bozulmaz.
- Sakin palet, ikondan türetilir: Kart = çuha yeşili, Taş = bordo, Tahta = ahşap, Kelime = çini mavisi. İkonun sarısı yalnız küçük vurgularda (geniş alanda göz yorar). Belirteçler `theme/tokens.ts`, kontrast `tokens.test.ts`.
- Durum yalnız renkle anlatılmaz: meşgul = kırmızı nokta + "Meşgul" yazısı.
- Bütün oyunlarda aynı iskelet: geri, menü, sıra göstergesi, puan ve el sonu hep aynı yerde.

## Aşamalar

### 0. Hazırlık ✓
- İkonun özgün hali `design/source/oyunhane-ikon.png` (2048×2048).

### 1. Yeni ad, ikon ve menü ✓ (17.12.2026)
- Ad ve ikon: `scripts/make-art.mjs` (`npm run icons -w @king/web`) ikonları ve menü resimlerini üretir; `vite.config.ts` manifest, `index.html`, `i18n/tr.ts`, README. Sekme ikonu küçük boyda karışık göründüğü için resmin kartlı kesitidir. "King" oyun adı olarak kalır.
- **Değişmeyecekler:** manifest `id`, `/king/` adresi ve `king.*` kayıt anahtarları. Değişirse kurulu uygulama ve kayıtlı oyunlar kaybolur.
- **Ana ekran:** solda ad; sağ üstte çevrimiçi sayısı, mektup simgesi (Aşama 2'de, davet kutusuyla birlikte) ve ayarlar. Altında üç büyük resimli kart: Kart oyunları, Taş oyunları, Tavla. Yarım oyun varsa tek satır "Devam et".
- **Bölüm ekranı:** büyük oyun kutuları, çok oynanan üstte.
- **Oyun sayfası** (bütün oyunlarda ortak şablon): Oyna, Arkadaşlarla oyna, Kurallar, Masa ayarları. King'in Hesap tut, dersler ve bulmacaları kendi sayfasına taşınır.
- Oyun kataloğu tek dosyada: `apps/web/src/games/catalog.ts` (id, bölüm, ad, hazır mı, kişi sayısı). Gezinme mevcut `openScreen/closeScreen` ile; telefonun geri tuşu da bir önceki ekrana döner.
- Yeni sürüm, kullanıcı menüdeyken kendiliğinden yüklenir (eskiden ancak ikinci açılışta görünüyordu). Oyun sırasında asla yenilenmez.

### 2. Çevrimiçi: meşgul durumu ve davet kutusu ✓ (17.12.2026)
- Listede yeşil nokta "Müsait", kırmızı nokta "Meşgul". Bilgisayara karşı oynayan da meşgul sayılır.
- Meşgul kişiye davet gidebilir. Sunucudaki engel (`apps/server/src/lobby.ts:107` ve `:165`) kalkar. Davet 45 saniye yerine 10 dakika bekler; oda kapanınca düşer.
- Davetler mektup kutusunda toplanır (simgede sayı). Oyundayken masayı kapatan pencere çıkmaz, yalnız simge uyarır. Kabul edilince süren bilgisayar oyunu kaydedilir; çevrimiçi oyundan çıkılacaksa önce sorulur.
- Davet ederken önce oyun seçilir, oda o oyunla açılır. *(İkinci oyun hazır olunca, Aşama 3'te: şimdilik yalnız King var.)*

### 3. Ortak altyapı + Okey ✓ (17.12.2026)
- Yeni paket `packages/games`. Ortak arayüz `GameModule`: kişi sayısı, kurallar ve doğrulaması, `createGame`, `apply`, `viewFor`, izinli hamleler, sırası gelenler, ağdan gelen hamlenin ayrıştırılması, koltuk çevirme. King mevcut motoruyla bu arayüze bağlanır, motoru değişmez.
- Gizli bilgi kuralı aynen sürer: yapay zekâ ve istemci yalnız oyuncunun görüşünü alır (ESLint sınırı + `boundary.test.ts` deseni).
- `room.ts`, `botWorker.ts` ve protokol oyun kimliğine göre modül seçer; 2–4 koltuk desteklenir. Web'de yeni oyunlar için tek ortak depo; King'in deposuna dokunulmaz.
- Okey: 4 kişi, gösterge/okey/sahte okey, seri ve küt, çift bitirme, okey atarak bitirme, 20'den düşme. Istaka: sürükle-bırak, "Seri diz" ve "Çift diz". Motorda el çözücü (en iyi diziliş) hem bitiş denetiminde hem yapay zekâda kullanılır.

### 4. 101 ✓ (17.12.2026)
Istaka ve taşlar Okey'den gelir. 101 ile açma, çift açma, işleme, ceza puanları, katlamalı ve eşli seçenekleri.

### 5. Batak ✓ (18.12.2026)
Varsayılan ihaleli tekli, en düşük 5, 10 el; ayarda eşli, koz maça, en düşük ihale, büyütme, koz kırma, sıfır el cezası. El almalı oyunların ortak parçaları: `packages/games/src/cards/` (yasal kart, görünen boş renkler, hızlı benzetim: Zor seviye görülmeyen kartları dağıtıp eli sonuna kadar oynatır) ve `apps/web/src/screens/tables/cards/` (masa, yelpaze el, son el, ihale ve renk seçici). 3-5-8 de bunları kullanacak.

### 6. Tavla (normal) ✓ (18.12.2026)
İki kişi. Zar, kırma, kapı, toplama, mars; 5 sayılık maç. Dokunarak oynanır (pul → yeşil hedef), tur bitmeden geri alınır, Tamam ile biter. Sürükleme yok: dar hanelerde dokunmak daha güvenli.

### 7. Pişti ve Pis Yedili ✓ (18.12.2026)
Pişti 2 kişi (4 kişi eşli ya da tekli), 151'e kadar. Pis Yedili 2–4 kişi: 7 → 3 kart (karşılık verilir), vale renk seçer, 8 pas geçirir, 10 yön değiştirir, as herkese 1 kart çektirir, son karttan önce "Tek" denir, 101'e kadar, az ceza kazanır. Ortak kart masası `center` (deste, yığın) ve `actions` (Kart çek, Pas) aldı.

### 8. Papaz Kimde ve 3-5-8 ✓ (18.12.2026)
Papaz Kimde 2–4 kişi: destede tek papaz (maça), çiftler kendiliğinden iner, bir öncekinin kapalı kartlarından biri çekilir; 3 el, en az kayıp kazanır. Seçim şansa dayalı, yapay zekâ seviyeleri aynı. 3-5-8: 3 kişi, 16'şar kart + 4 dip; dağıtan 8, solu 5, öbürü 3; dağıtan koz söyler, dipi alıp 4 gömer; fazla alan eksik alanla kart değiştirir (ayar). 14'ten çok kartlık el yelpazede sıkışır.

### 9. Turnuva tavlası (maç puanı, katlama küpü, Crawford) ve Kız tavlası ✓ (18.12.2026)
Turnuva tavlası Tavla motorunu küp, Crawford ve üçlü marsla kullanır (`makeTavla`); yapay zekânın katlama kararı ölçümle ayarlı kazanma tahmininden. Kız tavlası Ludii'deki Anadolu kuralıyla: pullar evde kapalı başlar, zarla açılır ve toplanır; seçim yok.

### 10. Son tur ✓ (18.12.2026)
Üç oyuncuyla baştan sona deneme, istatistiklerin bütün oyunlara açılması, cila.

**Her oyun şunlarla tamam sayılır:** `docs/kurallar/<oyun>.md` (yaygın kural + değişen masa ayarları + kaynak), motor ve simülasyon testleri, üç seviye yapay zekâ (Kolay, Orta, Zor; Zor'un Kolay'ı yendiği ölçülür), bilgisayara karşı ve çevrimiçi oynanış, kısa kurallar sayfası, kendi ayarları, internetsiz çalışma. Kural belirsizse en yaygını varsayılan olur, diğeri ayara konur ve özette kullanıcıya yazılır.

## Yeni oyun ekleme listesi

**Başlangıç tek komut:** `npm run yeni-oyun -- <kimlik> "<Ad>" <kart|tas|tahta|kelime> [kişi: 4 ya da 2-4]` (ör. `npm run yeni-oyun -- perisan "Perişan" tas 4`).
Çalışan bir yer tutucu oyun kurar (sırayla "Bitir"): motor, bot, test, tahta, kurallar belgesi ve bütün kayıtlar (`GAME_MODULES`, `GAME_KINDS`, katalog, tahta kaydı, simge, metinler, kısa test). Ortak dosyalara yalnız `// yeni-oyun:` işaretinin önüne satır ekler; bu işaretleri silme. Oyun katalogda `ready: false` başlar (menüde "Yakında").

**Kural: yeni oyun yalnız kendi klasörünü değiştirir.** Ortak bir parçada (masa çerçevesi, kart, taş, ayarlar, sunucu) eksik görülürse o ayrı bir adımdır: önce ortak parça, `npm run hizli -- ortak` ve vitrin; sonra oyuna dönülür. Böylece oyun üzerinde çalışırken yalnız `npm run hizli -- <oyun>` yeter, başka oyun bozulmaz.

**Hız:** her oyunun tahtası ayrı dosyada iner (`screens/tables/lazyPart.tsx`, kayıt `registry.tsx`); oyun sayfası açılınca önceden yüklenir. Yeni oyun ana paketi büyütmez.

Komuttan sonra:

1. Kurallar `docs/kurallar/<oyun>.md`; motor `packages/games/src/<oyun>/{view,game,ai}.ts` (`GameModule`). Görüşte başkasının eli yok; `ai.ts` `game.ts`'i içeri alamaz (ESLint).
2. Testler `packages/games/test/<oyun>.test.ts` (`playOut`, `expectNoLeak`; gizli bilgiyi `expectNoLeak` içinde karıştır), güç ölçümü `npm run -s measure -w @king/games -- <oyun> 400 hard easy`.
3. Ekran `apps/web/src/screens/tables/<oyun>/`: tahta bileşeni. Çerçeve, menü, özet, ayarlar, kurallar sayfası ve çevrimiçi masa ortaktır. Metinler `i18n/tr.ts` → oyunun bölümü, `gameFields`, `gameRules`; olay ve özet satırları `tables.events`, `tables.notes`.
   Masada hep duran yazı ve simgelere (koz, torba, köşedeki ad, deste sayısı) `data-solid` koy: puan tablosu yalnız işaretli öğelerden kaçar (`e2e/scoreboard.spec.ts` denetler).
4. Hazır olunca: katalogda `ready: true`; `apps/web/e2e/tableGames.ts` → `GAMES`'e satır (`step`). Erişilebilirlik, internetsiz ve çevrimiçi testler (`tables.spec.ts`) ve vitrin resimleri kendiliğinden çalışır.
5. Sunucuda `GAME_KINDS` değiştiği için yayında `sh deploy/yayinla.sh`.

## Bot karakterleri, kademeler ve rozetler (23.12.2026)

- **Karakterler** (`apps/web/src/bots/characters.ts`, metinler `tr.ts` → `characters`): her seviyede üç uydurma
  kahvehane karakteri (Kolay: Neşeli Cemile, Çaylak Kâzım, Dalgın Fehmi; Orta: Temkinli Rıza, Laf ebesi Nezih,
  Hesapçı Sevim; Zor: Atak Sabri, Sessiz Gül, Emektar Haşmet). Maç başlarken masaya seçilen seviyenin karakterleri
  oturur (dağıtımın tohumundan; kayıtta `cast`). Karakter yalnız tepki tonunu/sıklığını ve hamle temposunu belirler;
  oyun gücü seviyeden gelir. Plakaya dokununca karakter kartı (lakap, tavır, onunla maçların). Çevrimiçi yapay zekâ
  adları da karakter adlarıdır. King'de rakip seviyesi satırları "Sağdaki/Karşıdaki/Soldaki rakip".
- **Kademe** (her oyunda ayrı, `progress/progress.ts`): Çaylak → Gedikli (Orta ya da Zor'a karşı 5 galibiyet) →
  Masa Kurdu (Zor'a karşı 15) → Baş Köşe (Zor'a karşı 40); şans oyunlarında bütün galibiyetler. King'de seviye en zayıf rakip.
- **Rozetler** (19, cihazda, `king.progress`): İlk çay, Müdavim, Kibar oyuncu, Seri başı, Durdurulamaz, Zor lokma,
  Çok yönlü, Ocakçı, Kâğıtçı, Taşçı, Zarcı, Hamleci, Söz ustası, Rövanşçı, Gece kuşu, Usta eli, Pir, Masa sahibi, Sohbet ehli.
  Kumar çağrışımı, satın alma, şans kutusu yok. Sayılar sonuç listelerinden ayrı birikir (listeler 500/300 ile
  sınırlı); ilk açılışta eski sonuçlardan sessizce doldurulur. Yeni rozet/kademe maç bitince üstte kısa bildirim.
- Nerede: ana ekranda madalya düğmesi, oyun sayfasında kademe satırı. Vitrin `31_Kademe` bunları çeker.
  (30.12.2026'ya kadar adları Çırak, Kalfa, Usta, Pir'di; bu adlar artık çevrimiçi unvanların.)
- Sonra (yapılmadı): oyuna özgü rozetler (Pişti ustası, Mars, Çifte okey).

## Güç puanı ve unvanlar (30.12.2026)

Çevrimiçi maçlarda her oyun için ayrı güç puanı, hepsinden bir toplam puan. Unvanlar Çırak (tabure), Kalfa (sandalye),
Usta (koltuk), Pir (taht); puan düşünce unvan da düşer. Masada rozet plakanın köşesinde, sayı dokununca. Kurallar,
saklama ve taşıma kodu: `docs/PUAN.md`. Yapılmadı: unvanla açılan kart arkaları ya da masa örtüleri.

## Ara verme: "Pause" (30.12.2026)

Her oyunda, bilgisayara karşı ve çevrimiçi, sol üstte çıkışın yanında (`components/Pause.tsx`). İki seçenek:

- **Oyunu durdur:** hiçbir hamle ve süre işlemez. Masa örtülür (arada düşünülmesin); ortada "Pause", durduranın adı ve
  geçen süre (dk, sn) yazar. Durduran "Devam et" der; sıra süresi kaldığı yerden sayar.
- **Bot ile devam et:** oyun sürer, oyuncu dönene dek yerine bot oynar. "Masaya dön" ya da kendi hamlesi döndürür.

Çevrimiçi (`apps/server/src/baseRoom.ts` → "ara verme"; mesajlar `pause`, `unpause`; oda bilgisinde `pause`):

- Durduran bir partide toplam 2 dakika beklettiyse öbürleri "Beklemeden devam et" diyebilir; durduranın yerine bot oynar.
  Süreler toplanır: art arda durdurmak yeni 2 dakika vermez.
- Durduran odadan çıkarsa oyun sürer. Bağlantısı koparsa (telefon cebe girdi) ara sürer.
- Durdurulmuş odada bağlı kimse kalmazsa oda 10 değil 30 dakika bekler.
- Açık yarışta 4 kişiden kalabalıksa durdurma yok, yalnız "Yarış bensiz sürsün" (kelimeler pas geçilir).
- "Bot ile devam" güç puanında uzakta olmak gibidir: parti öyle biterse kazanılamaz (`docs/PUAN.md`).

Bilgisayara karşı: ara yalnız masadayken sürer. Oyundan çıkmak ayrıdır, süre tutulmaz; dönünce oyun duraklamış gelmez.
Yerime bot oynarken el özeti 6 sn görünür, sonra sonraki el başlar (`game/pause.ts`).

## Altı yeni oyun (23.12.2026)

Dama (Türk daması), Satranç, Domino, Kastet, Kelime Dizmece ve Kelime Yarışı. Her birinin kuralı, varsayılanı ve bot ölçümü `docs/kurallar/<oyun>.md`'de. Ortak parçalar:

- **Tahta** `screens/tables/squares/`: dama ve satranç aynı 8×8 tahtayı, dokun-seç ve sürüklemeyi, taş çizimlerini kullanır. "Pes et" (`ResignButton`) ikinci dokunuşta onaylanır.
- **İpucu** (`useHint.ts`): bilgisayara karşı, botun kendi hamlesini gösterir; çevrimiçinde yoktur.
- **Bir maç daha (rövanş, 24.12.2026)**: çevrimiçi oyun sonunda bütün oyunlarda aynı panel (`screens/online/Rematch.tsx`). Kurucu ayrıcalığı yok: masadaki insanların hepsi "Rövanş iste / Tekrar oyna / Kabul et" deyince maç kendiliğinden başlar. İki kişide karşı taraf onaylamadan başlamaz; üç-dört kişide iki kişi isteyince öbürleri 20 sn beklenir, katılmayanın yerine yapay zekâ oynar ("Masaya dön" ile geri gelir). Kalkan ya da bağlı olmayan beklenmez. Kural `baseRoom.ts` → `planRematch`.
- **Gerçek zamanlı oyun**: `GameModule.live` (`advance`, `wakeIn`, `botIn`). Saati bilgisayara karşı `tables/store.ts`, çevrimiçinde `moduleRoom.ts` işletir; motor kendisi saate bakmaz. Kelime Yarışı ve Word Race kullanır; ikisinin motoru ortaktır (`kelimeyarisi/race.ts` → `createRace(bank)`), yalnız soruları ayrıdır.
- **Sözlük**: `packages/games/src/words/` (Zemberek, Apache 2.0). `needsWords: true` olan oyundan önce `@king/games/words` ayrı parça olarak iner. Üretici: `scripts/sozluk.mjs`.
- **Beraberlik**: `winners: []` maçın berabere bittiği anlamına gelir; istatistikte kayıp sayılmaz.
- Bölüm resimleri: `design/source/bolum-tahta.svg`, `bolum-kelime.svg` (`npm run icons -w @king/web`).

## Üç test oyuncusu

Her biri ayrı bir yardımcı ajan. Kodu görmez; derlenmiş uygulamayı Playwright ile telefon boyutunda kullanır, ekran görüntüsüyle rapor verir.

| Oyuncu | Kim | Neyi sınar |
|---|---|---|
| Nuri, 67 | Emekli, kahve müdavimi, gözü zayıf, acele etmez | Büyük yazı (%130), okunurluk, yanlış dokunma, kaybolmama |
| Elif, 24 | Oyunları bilmiyor, sabırsız, tek elle kullanır | İlk oyuna kaç dokunuşta girdiği, kuralları öğrenme, arkadaş daveti |
| Kemal, 41 | Usta, kural takıntılı, kendi masa kuralları var | Kural ve puan doğruluğu, ayarlar, bağlantı kopması, meşgulken davet |

- **Ne zaman:** 2, 3, 6 ve 10. aşamaların sonunda.
- **Rapor:** görev tamamlandı mı, dokunuş sayısı, takıldığı yer, kanıt görüntüsü, önem (engelliyor / zorluyor / küçük).
- **Sonra:** "Engelliyor" ve "zorluyor" bulguları düzeltilir, aynı görev yeniden denenir. Sonuçlar `docs/TESTLER.md`'ye yazılır.
- Bu bir simülasyondur; gerçek kişilerin telefonda denemesinin yerini tutmaz.

## Kullanıcıdan gereken

**Sunucu:** ✓ 17.12.2026'da kullanıcının izniyle Oracle sunucusuna kuruldu (`deploy/README.md`). Yeni sürüm: `sh deploy/yayinla.sh`.

## Doğrulama (her aşamada)

1. `npm run check` ve `npm run test:e2e`. King'in mevcut 779 birim ve 13 tarayıcı testi yeşil kalır.
2. Yeni motorlarda rastgele binlerce oyun: taş/kart sayısı korunur, oyun hep biter, puan tutar, başkasının eli görüşe sızmaz.
3. Yeni ekranlar `e2e/a11y.spec.ts` ve `e2e/offline.spec.ts`'e eklenir. Telefon boyutunda ekran görüntülerine bakılır.
4. Çevrimiçi için iki tarayıcıyla `e2e/online.spec.ts`: davet, meşgul kişiye davet, kopup dönme.
5. Push sonrası CI ve Pages beklenir, canlı sitede bir el oynatılır. Sorun çıkarsa `git revert`.
6. Aşama sonunda devir notu güncellenir, kullanıcıya kısa özet yazılır ve sonraki aşamaya geçilir.
