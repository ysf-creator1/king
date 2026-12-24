# Kelime Yarışı

Motorun doğru kaynağı. Kod: `packages/games/src/kelimeyarisi/`. Kullanıcının tarifi (23.12.2026): harfler karışık verilir, kelime bulunur; 2, 3, 4 kişi; bulma süresine göre sıralama ve puan.

## Oynanış

- 2, 3 ya da 4 kişi (varsayılan 2); **herkes aynı anda** oynar, sıra yoktur.
- Herkese aynı karışık harfler gelir. Harflerin hepsi kullanılınca kelime denenir; yanlışın cezası yok.
- Aynı harflerden kurulan başka bir sözlük kelimesi de doğrudur (KALP / PLAK).
- Sürenin yarısında ilk harf, dörtte üçünde son harf herkese açılır.
- Biri bulunca öbürlerine en çok 20 saniye kalır. "Pas" diyen o kelimeyi bırakır.
- "Karıştır" her basışta biraz daha uzun bekletir (3, 5, 7, sonra hep 9 saniye); yeni kelimede baştan başlar. Art arda basıp kelimeyi harflere buldurmak olmasın diye (24.12.2026). Bekleme yalnız ekrandadır, hamle değildir.
- Kelime kapanınca cevap ve süreler en çok 7 saniye görünür; herkes "Sıradaki kelime" derse hemen geçilir.

## Puan

Bulma sırasına göre **10, 7, 5, 3**; bulamayan 0. Aynı anda bulanlar aynı puanı alır. Sonda en çok puan kazanır; eşitse toplam süresi kısa olan.

## Ayarlar

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Kaç kelime | 8 | 5, 10, 15 |
| Süre | 60 sn | 30, 45, 90 |
| Kelimeler | Karışık (kısa başlar, uzar) | Kısa (4–5 harf), Uzun (7–9 harf) |

## Kelimeler

1 025 bilinen kelime `scripts/yaris-kelimeleri.txt` içinde elle seçildi; `scripts/sozluk.mjs` her birinin öbür cevaplarını sözlükten bulup `puzzles.ts` dosyasını yazar.

## Süre nasıl işler

Gerçek zamanlı oyun: modülün `live` bölümü (`advance`, `wakeIn`, `botIn`). Bilgisayara karşı saati uygulama, çevrimiçinde **sunucu** tutar; bulma süresi sunucunun hamleyi aldığı andır. Masadan kalkınca (çevrimiçinde kimse bağlı değilken) saat durur. Oynayan insan kalmayınca botlar 8 kat hızlanır.

## Yapay zekâ

Botun bulma süresi seviyeye, harf sayısına ve şansa bağlıdır; cevabı görüşten değil sözlükten bulur. Bazı kelimeleri hiç bulamaz (Kolay %35, Orta %18, Zor %6).
