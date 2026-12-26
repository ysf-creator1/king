# Kelime Yarışı

Motorun doğru kaynağı. Kod: `packages/games/src/kelimeyarisi/` (`race.ts` ortak yarış motoru; İngilizcesi [Word Race](wordrace.md) de onu kullanır). Kullanıcının tarifi (23.12.2026): harfler karışık verilir, kelime bulunur; 2, 3, 4 kişi; bulma süresine göre sıralama ve puan.

## Oynanış

- Bilgisayara karşı 2, 3 ya da 4 kişi (varsayılan 2). Çevrimiçinde **100 kişiye kadar** (24.12.2026): odada boş koltuk görünmez, gelen listeye eklenir. **Herkes aynı anda** oynar, sıra yoktur.
- Çevrimiçinde tek başına başlatana bir yapay zekâ rakip olur. Masada olmayan oyuncunun yerine yapay zekâ yarışmaz, kelimeleri pas geçilir; dönünce kaldığı yerden sürer. Yarış başladıktan sonra odaya yeni kişi giremez.
- Herkese aynı karışık harfler gelir. Harflerin hepsi kullanılınca kelime denenir; yanlışın cezası yok.
- Aynı harflerden kurulan başka bir sözlük kelimesi de doğrudur (KALP / PLAK).
- **Kategori ipucu:** 10. saniyede kelimenin kategorisi harflerin üstünde yazar ("Diğer" kelimelerde türü: Eylem, Sıfat, İsim). Tek konu seçiliyse baştan görünür; "Çocuklar" ve "Diğer" konu söylemediği için onlarda da 10. saniyede çıkar.
- **Harf ipucu (26.12.2026, kullanıcı isteği):** her 10 saniyede bir harf herkese açılır ve kendi yerine oturur: önce ilk, sonra son harf (ikili kelimede iki kelimenin de), ardından ortadakiler karışık sırayla. En az iki harf hep kapalı kalır. Uzun kelimede harfler daha çabuk açılır: 8–9 harfte ilk ipucu, 10 harften sonra ilk iki ipucu ikişer harf açar (`lettersOpen`). **Biri kelimeyi bulsa da ipuçları sürer.** (Eskiden yalnız sürenin yarısında ve dörtte üçünde açılıyordu; rakip erken bulunca kelime ilk ipucundan önce kapanıyordu.)
- Açılan harf yerinden kalkmaz; oyuncunun doğru yere koyduğu harfler durur. Son boş yeri ipucu doldurursa kelime kendiliğinden denenir.
- **İkili kelime** (diş fırçası): harfler birlikte karışır, kutuların arası açıktır; dik telefonda 8 harften uzunsa ikinci kelime alt satırdadır. 10 kelimede 1–2 tane ("Deyimler" payı hariç).
- **Uzun kelimenin ek süresi (26.12.2026, kullanıcı isteği):** 6 harften sonraki her harf 5 saniye ekler (`extraTime`): 60 saniyelik oyunda 8 harf 70, 10 harf 80, 12 harf 90 saniye. İlk bulandan sonra kalan süre de o kadar uzar; bulamayana kelimenin tam süresi yazılır.
- Biri bulunca öbürlerine en çok 30 saniye (uzun kelimede ek süresiyle) kalır (en az üç harf daha açılır). "Pas" diyen o kelimeyi bırakır.
- "Karıştır" her basışta biraz daha uzun bekletir (3, 5, 7, sonra hep 9 saniye); yeni kelimede baştan başlar. Art arda basıp kelimeyi harflere buldurmak olmasın diye (24.12.2026). Bekleme yalnız ekrandadır, hamle değildir.
- Kelime kapanınca cevap ve süreler en çok 7 saniye görünür; herkes "Sıradaki kelime" derse hemen geçilir.

## Puan

Bulma sırasına göre **10, 7, 5, 3**; 5.–10. sıra **2**, sonrası **1**; bulamayan 0. Aynı anda bulanlar aynı puanı alır. Sonda en çok puan kazanır; eşitse toplam süresi kısa olan.

## Ayarlar

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Kaç kelime (oyun sayfasında ve oda kurarken de seçilir) | 10 | 5, 15, 20 |
| Süre | 60 sn | 30, 45, 90 |
| Kategoriler (oyun sayfasında ve oda kurarken) | Hepsi | 16 kategoriden bir ya da birden çok |
| Kelime seviyesi (oyun sayfasında ve oda kurarken) | Karışık (kolay başlar, zorlaşır) | Kolay, Orta, Zor, Ekstra zor; bir ya da birden çok |

## Kelimeler

Yaklaşık 5 000 kelime (800 kadarı ikili) `scripts/yaris-kelimeleri.txt` içinde kategori ve seviyesiyle elle seçildi (24.12.2026). `node scripts/yaris.mjs` her birinin öbür cevaplarını sözlükten bulup `puzzles.ts` dosyasını yazar. Bir kelime birden çok kategoride olabilir.

- **Kategoriler:** Çocuklar, Nostalji, Mutfak ve yemek, Hayvanlar, Doğa, Ev ve giyim, İnsan ve sağlık, Meslekler ve para, Okul ve tarih, Bilim ve teknoloji, Yol ve şehir, Spor ve oyun, Müzik/sinema/sanat, İller ve ülkeler, Deyimler ve ikilemeler, Diğer.
- **Seviye** bilinirliğe ve uzunluğa bakar: bilinen 4–5 harf kolay, 6–7 orta, 8–9 zor, 10–11 ekstra zor; az bilinen kelime bir ya da iki basamak yukarıda. İkili kelime 8 harfe kadar orta, 10'a kadar zor, üstü ekstra zor.
- **Seçim:** seçilen kategorilere eşit pay. Kategoride o seviyeden yeni kelime yoksa önce seçilen öbür seviyelere, sonra seçilen öbür kategorilere bakılır. Kategori seçilmediyse o seviyeden kelimesi olmayan kategorinin sırası başka kategoriye geçer. Aynı harflerden iki kelime bir oyunda sorulmaz. Seçilenlerde hiç yeterli kelime yoksa (ör. Deyimler + Kolay) en yakın seviyeden tamamlanır.

**Tekrar yok:** cihaz, son 7 günde sorulan kelimeleri (en çok 1 000) saklar; yeni oyunda bunlar sorulmaz. Odaya girerken liste sunucuya gider: odadakilerden birinin yakında gördüğü ve o odada sorulmuş kelimeler de çıkmaz. Yeni kelime kalmazsa en az kişinin gördüğü, sonra en eskisi kullanılır. Bulunmadan bırakılan kelime de sorulmuş sayılır.

## Süre nasıl işler

Gerçek zamanlı oyun: modülün `live` bölümü (`advance`, `wakeIn`, `botIn`). Bilgisayara karşı saati uygulama, çevrimiçinde **sunucu** tutar; bulma süresi sunucunun hamleyi aldığı andır. Masadan kalkınca (çevrimiçinde kimse bağlı değilken) saat durur. Oynayan insan kalmayınca botlar 8 kat hızlanır.

## Yapay zekâ

Botun bulma süresi seviyeye, harf sayısına ve şansa bağlıdır; cevabı görüşten değil sözlükten bulur. Bazı kelimeleri hiç bulamaz (Kolay %35, Orta %18, Zor %6).
