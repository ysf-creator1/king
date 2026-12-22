# Pis Yedili

Motorun doğru kaynağı. Kod: `packages/games/src/pisyedili/`.

Kaynaklar yöreden yöreye çok değişiyor; aşağıdaki varsayılanlar seçildi, farklılar masa ayarında.

## Masa

- 2–4 kişi (varsayılan 4), 52 kart, herkese 7 kart. Bir kart açılır (7, 8 ya da vale açılmaz).
- Dağıtanın sağındaki başlar; sıra sağa döner.

## Oynanış

- Açık kartla **aynı renk ya da aynı sayıda** bir kart atılır.
- Atacak kartı olmayan (ya da atmak istemeyen) desteden bir kart çeker. Çektiği uyuyorsa atabilir ya da pas der; uymuyorsa sıra geçer.
- **7:** sıradaki 3 kart çeker. Elinde 7 olan 7 atarak karşılık verir; ceza birikir (3, 6, 9…) ve sonrakine geçer.
- **Vale:** her kartın üstüne atılır; atan rengi seçer.
- **8:** sıradaki oyuncu pas geçer.
- Deste biterse atılanlar (üstteki hariç) karılıp deste olur.

## Puan

Elini ilk bitiren eli kazanır. Diğerlerine elinde kalan kartlar ceza yazar:

| Kart | Ceza |
|---|---|
| As | 11 |
| Vale | 25 |
| Papaz, kız | 10 |
| Diğerleri | üstündeki sayı |

Eli vale ya da 7 ile bitirirse cezalar iki katıdır. Biri 101 cezaya **ulaşınca** (tam 101 dahil) oyun biter; en az cezalı kazanır (kullanıcı kararı, 22.12.2026).

**Kilitlenme:** deste biterse atılanlar (üstteki hariç) karılıp deste olur. O da tükenmişse çekmek isteyen kart alamaz, sıra geçer. Herkes bir tur boyunca kart atamadan geçerse el kilitlenir: biten yoktur, herkes elindeki kartların cezasını yazar.

**Gizli bilgi:** masada herkes yalnız "kim hangi renk istenirken kart çekti" bilgisini görür; elinde o renk olup da blöf için çekenle kartı olmadığı için çeken ayırt edilmez (botlar da yalnız bunu bilir).

## Masa ayarları

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Elde kaç kart | 7 | 5 |
| 7 cezası | 3 kart | 2 kart |
| 7'ye 7 ile karşılık | Açık | Kapalı |
| 8 pas geçirir | Açık | Kapalı |
| Oyun kaç puan | 101 | 51, 151 |

Seçilmeyen yaygın çeşitler: 10 ile yön değiştirme, as ile pas, "son kart" demek zorunluluğu.

## Yapay zekâ

Kolay: oynayabildiğinden rastgele. Orta: cezası yüksek kartı önce atar, valeyi sona saklar, rengi elinde en çok olana çevirir. Zor: ayrıca sıradakinin kart sayısına ve hangi renkte çektiğine bakar; az kartı kalana 7 ve 8 basar, onun olmadığı renge geçer. Ölçüm (400 oyun, el başına ceza, az iyi): Zor 19,4 – Kolay 25,4; Zor 21,3 – Orta 22,5; iki kişide Zor 13,1 – Orta 14,6.
