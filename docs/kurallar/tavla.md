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
- **Kapılar kapalı** (kullanıcı kararı, 26.12.2026): kırık pulu olan oyuncunun gireceği altı hane de kapıysa boşuna zar atmaz; bir kapı açılana kadar rakibi üst üste atar. Turnuva tavlasında da geçerlidir (içeri giremeyen, katlama sırası da almaz).
- **Vur-kaç yasak** (kullanıcı kararı, 26.12.2026, daraltıldı 1.1.2027; ayardan açılır): kendi evinde (1–6. haneler) pul kıran pul, aynı turda **kendi pulunun üstüne gidip korunamaz** (kapıya kaçamaz). Vur-kaç sayılmayanlar: açıkta tek kalacağı haneye gitmek, bir pul daha kırmak, toplanmak. Kıran pulun üstüne ikinci pul gelirse biri serbestçe gidebilir. Evin dışında kıran pul yoluna devam eder. Kalan zar yalnız vur-kaçla oynanabiliyorsa oynanmaz. Turnuva tavlasında yasak yoktur. Kaynaklardaki yaygın kural daha sıkıdır (kıran pul hiç kıpırdamaz).
- **Toplama:** 15 pulun hepsi evdeyse pullar dışarı alınır. Zar tam tutmuyorsa, daha yukarıda pul kalmadığında en yukarıdaki pul toplanır.

## Kesinleşen oyun

Kullanıcı kararı, 26.12.2026; Turnuva tavlasında da aynı. Kod: `packages/games/src/tavla/ending.ts`.

- Pullar birbirini geçtikten sonra, kazanana hep en kötü (2-1), kaybedene hep en iyi zar (6-6) verilse bile sonuç değişmiyorsa oyun **kesinleşmiştir**. Tahmin değildir.
- Kaybedene ekranın ortasında sorulur: "Bu oyunu artık kazanamazsın" ya da "Mars'tan artık kurtulamazsın", oyunu bitirelim mi? Aynı anda karşısında "Kesin kazandın!" ya da "Kesin mars ettin!" kutlaması çıkar. Cevap gelene dek kimse oynamaz.
- **Evet:** oyun kesinleşen sayıyla (turnuvada küple çarpılmış) biter. **Hayır:** oyun sonuna kadar sürer, o oyunda bir daha sorulmaz. Bilgisayar hep bitirir ve bekletmez (1.1.2027; önce kutlama okunsun diye 4 kat bekliyordu).
- Kazanan belli ama mars (ya da üçlü mars) hâlâ kurtulabiliyorsa sorulmaz: oynanacak bir şey vardır. Kazanan zaten bu atışta kesin bitiriyorsa da sorulmaz.
- Ölçüm (Orta–Orta, 500 oyun): sınırı "binde beş ihtimal"e gevşetmek soruyu ortalama yalnız 0,6 atış öne alıyor; bu yüzden kesin hesap seçildi.

## Pes etme

Kullanıcı isteği, 2.1.2027; Turnuva tavlasında da aynı (Kız tavlasında yok).

- **Ne zaman:** iki oyuncudan biri pul toplamaya başladıktan sonra, sırası gelen oyuncu zar atmadan önce. **Pes et** düğmesi bir panel açar: "Ben pes ediyorum" ya da "Rakip pes etsin". İkisinin de sayısı düğmede yazar.
- **Kendisi pes eder:** oyun hemen biter. Maç sürer.
- **Teklif:** rakibe sorulur, cevap gelene dek oyun bekler. Kabul ederse oyun biter; reddederse hiçbir ceza yoktur, teklif eden zarını atar.
- **Tekrar:** her turda bir kez sorulabilir (üst üste sorup oyunu kilitlemek olmasın).
- **Sayı:** o anki konumdan, oyun sonundaki gibi: pes eden pul topladıysa 1, hiç toplamadıysa mars 2 (turnuvada pulu kırıkta ya da kazananın evindeyse 3, hepsi küple çarpılır). Böylece pes ederek marstan kaçılmaz.
- **Bilgisayar:** teklifi, oynamak neredeyse hiçbir şey kazandırmayacaksa (yaklaşık %2'den az umut) kabul eder; her seviyede aynı. Kendisi teklif etmez ve sorulmadan pes etmez.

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
| Vur-kaç (`hitRun`) | Kapalı (yasak) | Açık: kıran pul aynı turda kapıya kaçabilir |

Seçilen noktalar: katlama küpü yok (Turnuva tavlasında olacak); "mars" yalnız 2 sayıdır, üç kat (backgammon) yoktur.

## Ekran

Tahta, pullar ve zarlar kodla çizilir ve oynatılır (kullanıcı kararı, 26.12.2026; Turnuva tavlasında da aynı, Kız tavlasının tahtası ayrı). Görünüş ve oynama biçimi Ayarlar'da ve Masa ayarları'nda "Tahta" başlığında seçilir; kurallara ve çevrimiçi oyuna etkisi yoktur, herkes kendi ekranında kendi seçimini görür.

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Görünüş | Sedefli ceviz | İznik çinisi, Bordo kadife, Klasik |
| Zar atma | Savur (parmakla ya da düğmeyle) | Fincanla salla, Hızlı |
| Pul oynama | Tek dokunuş | Havadan, Kayarak (önce pul, sonra yer) |
| Gidilecek yer | İkisi birden | Hayalet pul, Işıklı dilim |
| Zar adı ("Şeş beş") | Açık | Kapalı |

- **Tek dokunuş:** dokunulan pul büyük zarla gider (oynanamıyorsa küçükle). Zarlara dokununca küçük zar öne geçer.
- **Sürükleme** her seçenekte olur; iki zarla (çiftte dört) gidilen yere tek seferde bırakılabilir.
- Turnuvada katlama hakkı varken zar yalnız zarlardan ya da fincandan tutularak atılır: yanlış dokunuş katlamayı kaçırmasın. Zar at düğmesi hep çalışır.
- **Geri al** ile **Tamam** arasında geniş boşluk vardır; Geri al çerçeveli ve oklu, büyük bir düğmedir (yanlış basılmasın).
- Tur bitene dek **Geri al** ile adımlar geri alınır. Rakibin zarı ve son oynadığı pullar ben zar atana dek belli olur.
- Hareket kapalıyken (Anında, Hareketi azalt) her şey beklemeden yerine geçer.

## Yapay zekâ

Her şey açık; gelecekteki zar bilinmez, zar herkese eşit rastgeledir. Konumu, kendi kendine 274 bin oyun oynayarak öğrenmiş küçük bir sinir ağı değerlendirir (1.1.2027, `tavla/ai/`): kazanma ve mars ihtimali. Bot pul ya da yol değil maçı kazanma ihtimalini büyütür: maça bir sayı kala mars kovalamaz, geride marsa oynar.

Dört seviye var (kullanıcı kararı, 1.1.2027). Fark, konumu ne kadar yanlış okuduğudur (`BLUR`); koşuda ve toplamada hiçbiri yanılmaz. Varsayılan Zor.

| Seviye | Nasıl oynar | Bir alttakini yenme (tek oyun) | Eski botun aynı seviyesini yenme |
|---|---|---|---|
| Kolay | Kapıyı ve vurmayı kaçırır | – | %71 |
| Orta | Bariz hamleyi görür, yakın hamlelerde şaşar | %83 | %61 |
| Zor | Yalnız yakın hamleleri karıştırır | %69 | %71 |
| Ekstra zor | Tam güç; en iyi hamleler için rakibin 21 zarını da hesaplar | %66 | %84 (eski Zor'a karşı, 93 oyun) |

Ağı yeniden eğitmek: `npm run tavla-egit -w @king/games -- KLASÖR`, sonra `npm run tavla-agirlik -w @king/games -- KLASÖR`. Ağırlıklar değişirse seviyeler yeniden ölçülür (`npm run measure -w @king/games -- tavla 400 expert hard`).

## Kaynak

Yaygın kahvehane kuralı; [bkgm.com/rules.html](https://www.bkgm.com/rules.html) ile karşılaştırıldı. Vur-kaç yasağı: [bkgm.com/variants/Tavla.html](https://www.bkgm.com/variants/Tavla.html), [mastersofbackgammon.net](https://mastersofbackgammon.net/en/articles/tavla-rules).
