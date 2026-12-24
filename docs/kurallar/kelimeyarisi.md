# Kelime Yarışı

Motorun doğru kaynağı. Kod: `packages/games/src/kelimeyarisi/`. Kullanıcının tarifi (23.12.2026): harfler karışık verilir, kelime bulunur; 2, 3, 4 kişi; bulma süresine göre sıralama ve puan.

## Oynanış

- Bilgisayara karşı 2, 3 ya da 4 kişi (varsayılan 2). Çevrimiçinde **100 kişiye kadar** (24.12.2026): odada boş koltuk görünmez, gelen listeye eklenir. **Herkes aynı anda** oynar, sıra yoktur.
- Çevrimiçinde tek başına başlatana bir yapay zekâ rakip olur. Masada olmayan oyuncunun yerine yapay zekâ yarışmaz, kelimeleri pas geçilir; dönünce kaldığı yerden sürer. Yarış başladıktan sonra odaya yeni kişi giremez.
- Herkese aynı karışık harfler gelir. Harflerin hepsi kullanılınca kelime denenir; yanlışın cezası yok.
- Aynı harflerden kurulan başka bir sözlük kelimesi de doğrudur (KALP / PLAK).
- Sürenin yarısında ilk harf, dörtte üçünde son harf herkese açılır.
- Biri bulunca öbürlerine en çok 20 saniye kalır. "Pas" diyen o kelimeyi bırakır.
- "Karıştır" her basışta biraz daha uzun bekletir (3, 5, 7, sonra hep 9 saniye); yeni kelimede baştan başlar. Art arda basıp kelimeyi harflere buldurmak olmasın diye (24.12.2026). Bekleme yalnız ekrandadır, hamle değildir.
- Kelime kapanınca cevap ve süreler en çok 7 saniye görünür; herkes "Sıradaki kelime" derse hemen geçilir.

## Puan

Bulma sırasına göre **10, 7, 5, 3**; 5.–10. sıra **2**, sonrası **1**; bulamayan 0. Aynı anda bulanlar aynı puanı alır. Sonda en çok puan kazanır; eşitse toplam süresi kısa olan.

## Ayarlar

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Kaç kelime (oyun sayfasında ve oda kurarken de seçilir) | 10 | 5, 15, 20 |
| Süre | 60 sn | 30, 45, 90 |
| Kelimeler | Karışık (kısa başlar, uzar) | Kısa (4–5 harf), Uzun (7–9 harf) |

## Kelimeler

1 025 bilinen kelime `scripts/yaris-kelimeleri.txt` içinde elle seçildi; `scripts/sozluk.mjs` her birinin öbür cevaplarını sözlükten bulup `puzzles.ts` dosyasını yazar.

**Tekrar yok:** cihaz, son 24 saatte sorulan kelimeleri (en çok 400) saklar; yeni oyunda bunlar sorulmaz. Odaya girerken liste sunucuya gider: odadakilerden birinin yakında gördüğü ve o odada sorulmuş kelimeler de çıkmaz. Yeni kelime kalmazsa en az kişinin gördüğü, sonra en eskisi kullanılır. Bulunmadan bırakılan kelime de sorulmuş sayılır.

## Süre nasıl işler

Gerçek zamanlı oyun: modülün `live` bölümü (`advance`, `wakeIn`, `botIn`). Bilgisayara karşı saati uygulama, çevrimiçinde **sunucu** tutar; bulma süresi sunucunun hamleyi aldığı andır. Masadan kalkınca (çevrimiçinde kimse bağlı değilken) saat durur. Oynayan insan kalmayınca botlar 8 kat hızlanır.

## Yapay zekâ

Botun bulma süresi seviyeye, harf sayısına ve şansa bağlıdır; cevabı görüşten değil sözlükten bulur. Bazı kelimeleri hiç bulamaz (Kolay %35, Orta %18, Zor %6).
