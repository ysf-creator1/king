# Test oyuncuları: sonuçlar

Üç farklı karakterde yardımcı ajan, derlenmiş uygulamayı telefon boyutunda kullanır (`docs/OYUNHANE.md` → "Üç test oyuncusu"). Bu bir simülasyondur; gerçek kişilerin denemesinin yerini tutmaz.

## 1. tur: Aşama 2 sonunda (17.12.2026; King, çevrimiçi, davet)

Engelleyen bulgu yok. Üç oyuncu da bütün görevlerini tamamladı.

| Oyuncu | Bulgu | Önem | Ne yapıldı |
|---|---|---|---|
| Nuri, 67 | Yazı boyutu uygulamadan ayarlanamıyor | zorluyor | Ayarlar → Yazı boyutu eklendi |
| Nuri, 67 | Bazı yazılar küçük | zorluyor | Alt sınır 13 px'e çekildi |
| Elif, 24 | Derste iki dokunuş gerektiği belli değil | zorluyor | Ders ipuçları yeniden yazıldı |
| Elif, 24 | Derste açıklanmayan terimler | zorluyor | 5. dersin dili sadeleşti |
| Elif, 24 | Masada iki "Deniz" olabiliyor | zorluyor | Yapay zekâ adları oyuncularınkiyle çakışmıyor |
| Kemal, 41 | Bağlantısı kopan oyuncu diğer ekranda hemen belli olmuyor | zorluyor | Sunucu kopuşu en geç 20 saniyede fark ediyor (önce 40); koltukta "Bağlantı koptu" yazıyor |
| Kemal, 41 | Çevrimiçi odada seçilen masa kuralları görünmüyor | küçük | Bekleme ekranında standarttan farklı ayar sayısı yazıyor |
| Kemal, 41 | Hesap tut'ta "Geri al" yenilemeden sonra kapalı | küçük | Değişmedi: eski el satırına dokunup düzeltilebiliyor |

Kemal ayrıca 11 elin ve 6 ellik hesabın puanını elle doğruladı; yanlış puan ya da kural ihlali bulmadı.

## 2. tur: Aşama 6 sonunda (18.12.2026; Okey, 101, Batak, Tavla, çevrimiçi Tavla ve Batak)

Engelleyen bulgu yok. Elif ve Nuri bütün görevlerini, Kemal dört görevin üçünü tamamladı. Kemal'in elleri 101'de açmaya yetmediği için açma ve işleme denenemedi.
Kemal bütün Batak ellerini (üç ayar düzeni: ihaleli tekli, eşli, koz maça) ve Tavla hamlelerini kendi kural hesabıyla karşılaştırdı: kural ya da puan hatası yok. Kopan oyuncu diğer ekranda 19 sn'de görünüyor.

| Oyuncu | Bulgu | Önem | Ne yapıldı |
|---|---|---|---|
| Elif, Nuri | Kart ilk dokunuşta yalnız kalkıyor; "tekrar dokun" ekranda yazmıyor | zorluyor | Seçili kart varken durum satırında "Oynamak için karta bir daha dokun" |
| Elif | Batak ihalesinde sayının ne olduğu yazmıyor | zorluyor | "İhale sende: kaç el alacağını söyle ya da geç" |
| Elif | Batak'ta "el" iki anlamda | zorluyor | Üst çubuk "Dağıtım 1/10" oldu; "el" yalnız alınan el |
| Elif, Nuri | Tavla'da kırık pul fark edilmiyor; "oynayacak yer yok" nedeni yok | zorluyor | "Kırık pulun var: önce ortadaki şeritteki pula dokun"; "kırık pulun rakibin evine giremiyor" |
| Elif, Nuri | Tavla'da bilgisayarın ne attığı, ne yaptığı görünmüyor | zorluyor | Durum satırı: "Mert 5-3 attı, pulunu kırdı. Sıra sende: zar at" |
| Nuri | Tavla haneleri dar (≈ 24 px) | zorluyor | Pul seçilince gidebileceği yerler büyük düğme olarak da çıkar ("4. haneye (2)", "Topla (6)") |
| Nuri | Batak "Son el" kısa ve kimin aldığı yok | zorluyor | 4,5 sn kalır, "Son eli Ayşe aldı" yazar |
| Nuri, Kemal | 101 "Yine de at" uyarısı kayboluyor, nedeni yazmıyor | zorluyor | Durum satırında kalır: "Bu taş pere işliyor: atarsan 101 ceza" |
| Nuri | 101 el sonunda +202'nin nedeni yok | zorluyor | "Sen açamadın: +202" ve "Az puan iyidir" satırı |
| Elif | Tavla davet bağlantısı "Oda kur: King" sayfası açıyor | zorluyor | Bağlantı oyunu taşır (`oyun=`); davetle gelince "Davet: Tavla odasına katıl", oda kurma gizli |
| Kemal | Bağlantısı kopan oyuncunun kendi ekranında uyarı yok | zorluyor | İnternet gidince hemen "Bağlantı koptu, yeniden bağlanılıyor…" ve yeniden bağlanma |
| Elif | "Sen 6-6 attı", "Sen hiç el alamadı" | küçük | Oyuncunun kendisi için ayrı metinler ("6-6 attın", "Hiç el alamadın") |
| Elif | Pasif "Katıl" düğmesi basılabilir görünüyor | küçük | Pasif ana düğme gri |
| Elif | Tavla'da "Boş koltuklara yapay zekâ" garip | küçük | İki kişilik oyunda gizli |
| Elif | Gizlilik metni Tavla'da "kartlar" diyor | küçük | "hamlelerin" |
| Nuri | Kurallar sayfasında Geri düğmesi kayıp gidiyor | küçük | Başlık ve Geri üstte sabit |
| Kemal | Takma ad, Masa ayarlarına gidip dönünce siliniyor | küçük | Yazılan ad korunuyor |
| Kemal, Elif | "−6" ile "-6" farklı | küçük | Hepsi "−6" |
| Kemal | Koz maçada "ihaleyi düşünüyor" | küçük | "sözünü düşünüyor" |
| Elif | Okey kurallarında "per", "küt" tanımsız | küçük | Kurallarda per, küt ve sahte okey açıklandı (101 de) |
| Nuri | Masadan kalk oyun sayfasına götürüyor | küçük | Değişmedi: oyun sayfasında "Devam et" ve kurallar var |
| Nuri | Ana ekranda yalnız son oyunun "Devam et"i | küçük | Altında "Yarım kalan öbür oyunlar" düğmeleri |
| Kemal | Eşli seçilince en düşük ihale 8'e geçmiyor; koz maçada "En düşük ihale" görünüyor | küçük | Eşli 8'e çeker, koz maçada satır gizli |
| Kemal | Çevrimiçi ayarlarda "Bilgisayarın seviyesi" de görünüyor | küçük | Oda kurarken masa ayarlarında yalnız kurallar |
| Kemal | 101'de masadaki perlerde okeyin yerine geçtiği taş okunmuyor | küçük | Ekran okuyucu "okey, … yerine" der |

## 3. tur: Aşama 10 (18.12.2026; Pişti, Pis Yedili, Papaz Kimde, 3-5-8, Turnuva ve Kız tavlası, çevrimiçi Pişti ve 3-5-8)

Bir engelleyen bulgu çıktı ve düzeltildi: Turnuva tavlasında bilgisayar (Orta, Zor) katlayınca bilgisayara karşı masada "Kabul et / Pes et" düğmeleri çıkmıyordu, oyun "Mert oynuyor"da kalıyordu. Masa sırayı `turn`dan okuyordu; artık kararı bekleyenleri (`acting`) okur. Çevrimiçi masa zaten doğruydu.
Kemal şunları elle doğruladı:
- 3-5-8: iki dağıtım ve bir çevrimiçi dağıtım (hedefler, gömme, renge uyma, kart alışverişi, puanlar).
- Turnuva tavlası: küp ×2, Crawford oyununda küp yok, sonra küp geri geliyor.
- Pişti puanları, Pis Yedili cezası.
- Batak eşli → 8, koz maçada satır gizli.

Kural ya da puan hatası bulmadı.

| Oyuncu | Bulgu | Önem | Ne yapıldı |
|---|---|---|---|
| Kemal | Turnuva tavlası Zor'da "Mert oynuyor"da donuyor | engelliyor | Düzeltildi (yukarıda); birim testi eklendi |
| Kemal | Pis Yedili el sonunda rakiplerin kalan kartları görünmüyor | zorluyor | El bitince eller açılır, her oyuncunun cezası yazılır |
| Kemal | Kolay hiç katlamıyor, kabul/pes akışı görülmüyor | zorluyor | Sonradan: Kolay erken (kötü) katlar; Zor yine Kolay'ı 161–39 yener |
| Kemal, Elif | 3-5-8 gömerken "Oynamak için karta bir daha dokun" | zorluyor | "Gömmek için…", alışverişte "Vermek için…" |
| Elif | 3-5-8 kart alışverişi tek yoğun cümle | zorluyor | Cümle açıldı: "O renkte ondan büyüğün olmadığı için kart ona geri döndü" |
| Elif | Gömmenin ne olduğu anlatılmıyor | zorluyor | "{ad} dipteki 4 kartı aldı, 4 kart gömüyor" |
| Elif | Pis Yedili: bilgisayar vale atınca seçtiği renk yazmıyor | zorluyor | "Zeynep vale attı: Karo olsun" |
| Elif, Kemal | 3-5-8 ve tavlada "el" hem alınan el hem tur | zorluyor | Özet başlığı ve düğme: tavlada "oyun", 3-5-8'de "dağıtım" |
| Nuri, Elif | Pişti'de puan el sonuna kadar 0 | zorluyor | Plakada "15 kart · pişti +10"; toplam el sonunda yazılır |
| Nuri | "Mert tarafının piştileri: 10" | zorluyor | "Mert tarafı piştilerden 10 puan aldı" |
| Nuri | Pişti istatistiği bir elden sonra boş | zorluyor | Boş istatistik, oyunun hedefe ulaşınca bittiğini söylüyor |
| Nuri | "Ayşe, Mert kart çekiyor" | zorluyor | "Ayşe, Mert elinden kart çekiyor" |
| Nuri | "Kayıp" sütunu ile "Az puan iyidir" farklı söz | küçük | "Az olan iyidir: oyunun sonunda en azı olan kazanır" |
| Kemal | 3-5-8 kurallarında "solundaki" | küçük | "Dağıtandan sonraki (sağındaki); oyun saatin tersine döner" |
| Kemal | Üçlü marsın ayar olduğu yazmıyor | küçük | Kurallara eklendi |
| Kemal | Pişti kuralı "ulaşan", ayar "geçen" | küçük | İkisi de "ulaşan" (motor ≥ hedef) |
| Kemal | Koz maçada "Hiç el alamayana eksi" görünüyor | küçük | Koz maçada gizli |
| Nuri | "Masadan kalk" oyun sayfasına götürüyor | zorluyor | Değişmedi (2. turdaki karar) |
| Elif | 20 kartlık elde kart başına ~34 px; gömmede çift dokunuş, geri alma yok | zorluyor | Sonradan: gömmede kartlar tek dokunuşla seçilip bırakılır, "Göm (n/4)" düğmesi |
| Elif | Papaz Kimde'de karar az, papaz uzun dolaşıyor | küçük | Değişmedi: oyunun doğası |
| Nuri | Kız tavlasında kapalı/açık pul farkı yalnız şekilde | küçük | Değişmedi: kapalı pul sayısı yazılı |
| Nuri, Elif | Üst köşedeki simge düğmeler (Davetler, Ayarlar, Menü) | küçük | Değişmedi |

## 4. tur: Tasarım ve hareket (18.12.2026; bütün oyunlar, dikey ve yatay)

Testçiler: Selin (arayüz), Burak (kullanım), Can (iyi oynayan genç), Ece (orta seviye genç), Hasan amca (56, kahvehane oyuncusu). Önerilerden bir tasarım tuvali yapıldı; kullanıcı klasik kart yüzünü, gerçek okey taşını ve kahvehane tavla temasını seçti. Seçilmeyen başlıklarda önerilen seçenek uygulandı.

| Kim | Bulgu | Karar |
| --- | --- | --- |
| Selin, Hasan | Kart yüzleri gerçek kâğıda benzemiyor | Klasik yüz: sayılarda gerçek simge dizilimi, papaz/kız/vale için özgün iki başlı figür |
| Hasan, Ece | Renk şekilleri (okey) alışılmamış | Gerçek taş: sayı + renk noktası; şekiller Ayarlar → Görünüm'de seçenek. Sahte okey yeşil halka |
| Hasan, Can | Tavla tahtası oyun gibi değil | Kahvehane teması: ceviz çerçeve, ince üçgenler, fildişi/abanoz pul, hane numaraları, küp barda |
| Can, Burak | Tavlada aynı pulu iki zarla iki ayrı hamle | Toplam hedef (ör. "6+5") tek dokunuşla; pul ara haneye uğrayıp kayar |
| Burak | Son zardan sonra "Tamam" fazladan dokunuş | Sıra 2 sn sonra kendiliğinden geçer, "Geri al" o arada açık; "Tamam ile onayla" Ayarlar'da |
| Burak, Ece | Kartı iki dokunuşla oynamak | Varsayılan "Tek dokunuş"; eski "Dokun-seç" kullanıcıları da taşındı |
| Hepsi | Telefon yan dönünce masa sığmıyor | Bütün oyunlarda yatay düzen: oyun alanı solda, oyuncu ve düğmeler sağda; okey/101 ıstakası yatayda 2×15 |
| Can | 101'de "Seri diz" seriyi bölüyor | Geç gelen grup bütün olarak boş yere konur; ıstaka genişliği değişince taşlar yeniden yerleşir |
| Ece, Hasan | Hareket hızlı, ne olduğu kaçıyor | Normal hız eskisinin iki katı süre (Hızlı = eski Normal); kart/taş yere iner, çekilen taş ıstakaya düşer ve parlar, zar yuvarlanır, pul kayar |
| Selin | Rakip sırasında soluk düğmeler | Rakip oynarken "At", "Tamam", "Zar at" görünmez (yeri korunur) |
| Hasan | Ortadaki kartı kimin attığı belli değil | King ve kart oyunlarında ortadaki kartta oyuncunun baş harfi |
| Hasan | Batak'ta "Geç" | "Pas" |
| Ece | 101'de "93 / 101" ne demek | "Açmaya: 93 / 101" |
| Burak | Bildirim balonları, ortak oyuncu kutusu, atılan taş geçmişi | Ertelendi |

## 5. tur: Gerçek masa hissi ve ekran boyları (18.12.2026; 11 oyunun hepsi, dikey, yatay, tablet, bilgisayar)

Testçiler: Selin (arayüz, boyutlar: 360 → 2560 px), Ece (dikey telefon), Burak (hareket ve zamanlama), Hasan amca (gerçek masa hissi), Can (yan dönük telefon: 844×390, 740×360, 667×375). Her biri 11 oyunun hepsini denedi.

| Kim | Bulgu | Karar |
| --- | --- | --- |
| Hasan, Ece, Burak | Kart, taş birden beliriyor, birden kayboluyor; dağıtım yok | Ortak uçuş katmanı (`components/flight`): her kart/taş kalktığı yerden (deste, oyuncu, el, yığın) gideceği yere yay çizerek uçar, rakibinki kapalı gider, gerekirse yolda açılır. Dağıtım ortadan oyunculara, çekme desteden ele, toplanan el kazanana, Pişti'de yığın alana gider |
| Hasan, Ece | Rakiplerin elleri görünmüyor | Kart oyunlarında rakip plakasının altında kart sayısı kadar küçük kapalı yelpaze; uçuşlar bu yelpazeden kalkar ve oraya iner |
| Hasan, Ece | Papaz Kimde'de kart nereden nereye gitti belli değil | Çekilen kart çekilenin yelpazesinden çekene uçar; çift ortaya atılır; çekme paneli yalnız sıra bendeyken |
| Hasan | 3-5-8'de dipteki 4 kart ve gömme görünmüyor | Dipteki kartlar koz seçilene dek ortada kapalı; kozu seçene uçar, gömülenler ortaya iner. Kart verme/alma da uçar |
| Burak, Hasan | Tavlada rakip hamleleri hep birden, zarlar hemen kayboluyor | Rakibin pulları birer birer (aralarında 150 ms) kayar; rakibin zarı ben zar atana dek tahtada kalır; hamle bitmeden sıra ve "Zar at" gelmez; benim zarım durmadan oynanabilir haneler yanmaz |
| Hasan | Kız tavlasında açılan pul kaçıyor | Zar durduktan sonra pullar açılır/toplanır, o sırada "Zar at" kapalı |
| Hasan | Pişti'de toplanan kart yerde açık, altında "Yer boş" | Alma sırasında "Mert alıyor" yazar, sonra kartlar alana uçar |
| Hasan, Burak | Ortaya basılan bildirimler yığını/desteyi örtüyor | Bildirim, olayın sahibinin plakasının yanında küçük balon |
| Hasan, Ece, Burak | Destek kapalıyken de yardımlar çıkıyor; yeni kullanıcıda destekler açık | Destekler varsayılan kapalı. Kapalıyken: King'de ampul ve kart takibi düğmesi yok, oynanamaz kart soluklaşmaz (bütün kart oyunları), 101'de "Henüz açan yok…" ve "Açmaya: x/101" yok, tavlada "Yeşil yer…" açıklaması yok |
| Selin | Bilgisayarda kart ve taşlar her boyda aynı (telefon) boyutta, iki yanda boş şerit | Kart ölçeği ekrana göre (`game/cardScale.ts`): bilgisayarda kart yüksekliği ekranın ≈%16'sı (120–180 px), tablette kısa kenara göre; taşlar ve küçük kart arkaları da aynı ölçekle büyür. Masa 16:9 ekranı doldurur |
| Can, Ece, Selin | Okey'de köşedeki taş kimin belli değil | Üst köşelerde sahibinin adı |
| Can | Yan dönük telefonda King kontrat paneli eli ve plakaları örtüyor | Panel sıkı: 9 kontrat 2 satır, elin üstünde biter; eldeki kart değerleri görünür |
| Can | Yatayda el sonu sayfasının başlığı kesiliyor | Sayfa başlığı üstte sabit; sayfa ekran boyunu aşmaz |
| Can | Turnuva tavlasında sağ sütunda plakalar üst üste biniyor | Sağ sütun sığmazsa aşağı kayar, durum yazısı en çok 3 satır |
| Can | 3-5-8 koz ve Pis Yedili renk paneli plakaları örtüyor; renk seçerken "Kart çek" açık | Yatayda paneller tek sıra, elin üstünde; renk seçerken "Kart çek" gizli, durum "Rengi seç" |
| Can, Selin | 101'de per alanı yatayda küçük; tavla tahtası oranı, zar boyu; ana ekran yatayda tek sütun | Sonraki tura bırakıldı |

## 6. tur: Kullanıcı istekleri (20.12.2026; 10 madde)

| İstek | Karar |
| --- | --- |
| Büyük ve belirgin kart yüzü, ahşap oyuncu plakaları | Köşede büyük sayı ve renk simgesi (kart genişliğinin %38'i / %24'ü); ortada tek büyük simge, 10 kupada 10 simge yok; resimli kartlarda figür küçük. Oyuncu plakaları ahşap (`--wood`), altın kenar, sıradaki oyuncu parlar; çuha biraz açıldı |
| Üst üste binen kartlarda yazılar birbirine giriyor; el alırken bekleme | Pişti yığınında yalnız üstteki kartın yüzü görünür, alttakiler kenar olarak; alışta alınan kart, altındakinin köşesi açıkta kalacak kadar yana kayar. Alış görüntüsü kısaldı (el bekletme süresinin %60'ı) ve oyunu bekletmez: sıradaki kart hemen atılabilir |
| Okey taşı ıstakada ters dursun, dokununca 2 sn düz görünsün | Okey ıstakada ters; ilk dokunuş yalnız yüzünü gösterir (yanlışlıkla atılmasın), 2 sn sonra yine döner; açıkken dokunuş seçer/atar |
| Oyunun üstünde çıkış simgesi, onaylı çıkış | Bütün masalarda sol üstte çıkış düğmesi; "Oyundan çıkılsın mı?" (Vazgeç / Çık). Çevrimdışı oyun kaydedilir |
| Ekranda çok yazı | Ayarlar → "Bilgi yazıları" (varsayılan kapalı): kapalıyken durum yazıları ekran okuyucuya kalır, ekranda görünmez; önemli uyarılar masanın ortasında küçük bir balon |
| Bilgisayarda kartlar küçük, ekran boş | Bilgisayarda kart yüksekliği ekranın ≈%20'si (140–220 px); King'de ortadaki el bilgisayarda küçültülmez (yalnız yan dönük telefonda); Okey/101 ortadaki ve köşedeki taşlar büyüdü |
| 101: elin anlık değeri, işler taş uyarısı, "Hepsini işle" | "Açmaya: x / 101" hep görünür. Ayarlar → "101'de işler taş uyarısı" (varsayılan açık; kapalıyken işleyen taş da uyarısız atılır). Açtıktan sonra "Hepsini işle" işleyen taşları sırayla yere işler (okeyi ve son taşı elde bırakır) |
| Taş/kart atma ön ayarı tek dokunuş | Okey ve 101'de de oynama biçimi ayarı geçerli: tek dokunuş (ön ayar) taşı hemen atar, "dokun-seç" seçili taşa ikinci dokunuşta atar, "sürükle" yalnız seçer |
| Koz ya da oyun adı orta üstte | Üst çubuğun ortasında oyun adı/kontrat ve koz rozeti. Bilgisayarda masanın üst ortasında kendi satırında (karşı oyuncu plakası ve tavla tahtası onun altından başlar); yan dönük telefonda yer dar olduğundan sağ sütunda |
| Animasyon hızı 1–10 | Ayarlar → "Hareket hızı" 1 (en yavaş) … 10; ön ayar 4 (eski Normal ≈ 5,5). Kart/taş uçuşu, rakip bekleme süresi ve el bekletme aynı ölçekle değişir; "Anında" seçeneği kalır |

### 6. tur ek (20.12.2026): Papaz Kimde hızı

| İstek | Karar |
| --- | --- |
| Papaz Kimde hızlı; eşleşip giden kartlar görünmüyor | Atılan son çift ortada açık kalır ("Çekilen" ve "Eşi" yazılı; altında kimin kimden hangi kartı çekip neyle eşleştirdiği). El bitene dek, yeni çift atılana kadar durur; sıra sendeyken kapalı kartların üstünde küçük görünür. Görüşe `lastDraw.paired` eklendi (çift zaten herkese açık atılır). Bu masada uçuşlar 1,6 kat, bot bekleme 1,5 kat yavaş (`GameModule.pace`); çift atılınca masa bekler (`holds`) |

### 6. tur ek 2 (20.12.2026): Pişti, baş harfler, 101 düzeni

| Bulgu | Karar |
| --- | --- |
| Pişti'de kart atarken ortadaki kart bembeyaz oluyor | Yığının alt kartları gizlenmiyor; kartlar aynı yerde, karttan türeyen hafif eğiklikle üst üste (üstteki alttakinin yazılarını örter). Atılan kart uçarken alttaki kart olduğu gibi görünür |
| Pişti'de alışta iki kez toplama | Alış anında alttaki kartlar ayrıca uçmaz; gösterim bitince hepsi bir kez alana gider. Gösterim, alan kart yere indikten sonra görünür kalacak kadar sürer |
| Ortadaki kartın altında baş harf gereksiz | Kaldırıldı (kimin attığı ekran okuyucuya kalır) |
| 101'de "Sen" plakası çok yer kaplıyor | Kendi plakan yerine küçük sayaç hapı: "72 / 101" (açtıysan "Açtın"); sıra sendeyken altın kenar; süre varsa yanında |
| 101 yan dönük telefonda per alanı hiç görünmüyor | Sağ sütun düğmeleri sıkı (Seri diz / Çift diz yan yana, ana düğme altta); alt satırın yüksekliğini ıstaka belirler. Plakalar tek satır, per ve deste taşları küçük: per alanı ekranın yarısına yakın. Okey ve diğer taş/tavla masaları da aynı sıkı düğmeleri kullanır |
| Okey'de de yatay ekran 101 gibi olsun | Kendi plakan yerine küçük puan hapı ("20 puan"; ortak `MeChip`, dikeyde de); yan dönük telefonda rakip plakaları tek satır ve resimsiz, masadaki taşlar biraz büyük |

### 24.12.2026: 101'de "Aç" düğmesi, sıra rengi

| İstek | Karar |
| --- | --- |
| "At"ın soluna "Aç"; altında "eldeki sayı / 101", yetmiyorsa pasif, aşınca renkli, katlamalıda o anki sınır | Soluk (dokununca kaç puan eksik olduğunu söyler), yetince yeşil kenar, sıra sendeyken ve taş çekilince dolu yeşil. Açtıktan sonra yerine, inecek per varsa "Yere indir". Istakanın üstündeki sayaç hapı ve "Sıra sende" kalktı |
| Sıranın kimde olduğu sarı çizgiyle belli olmuyor | Bütün oyunlarda mavi çerçeve (`color.turn`) ve üstünde yarı saydam üçgen; sıra sendeyken ıstaka da çerçevelenir. Kırmızı seçeneği de gösterildi, kullanıcı maviyi seçti |
| 101 yatay telefonda çok boşluk varken yerdeki taşlar küçük | En büyük boy 34 → 44 px (yer dolunca yine kendiliğinden küçülür); sağ sütunda deste ve atılan taşlar büyüdü, "Gösterge" ile "Buraya at" bitişik değil |
| 101'de çift çoksa yan yana iki çift; çiftlerde dikey boşluk geniş | Sütun sayısı (1–3) yere göre seçilir, az çiftte tek sütun kalır; per ve çift sıralarının arası aynı, 3 px |
