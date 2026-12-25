# Pis Yedili

Motorun doğru kaynağı. Kod: `packages/games/src/pisyedili/`.

Kaynaklar yöreden yöreye çok değişiyor; aşağıdaki varsayılanlar seçildi, farklılar masa ayarında.

## Masa

- 2–4 kişi (varsayılan 4), 52 kart, herkese 7 kart. Bir kart açılır (7, 8, 10, vale ya da as açılmaz).
- Dağıtanın sağındaki başlar; sıra sağa döner.

## Oynanış

- Açık kartla **aynı renk ya da aynı sayıda** bir kart atılır.
- Atacak kartı olmayan (ya da atmak istemeyen) desteden bir kart çeker. Çektiği uyuyorsa atabilir ya da pas der; uymuyorsa sıra geçer.
- **7:** sıradaki 3 kart çeker. Elinde 7 olan 7 atarak karşılık verir; ceza birikir (3, 6, 9…) ve sonrakine geçer.
- **Vale:** her kartın üstüne atılır; atan rengi seçer.
- **8:** sıradaki oyuncu pas geçer.
- **10:** oyunun yönü değişir; bir sonraki 10'a kadar öyle sürer. Her el sağa dönerek başlar. İki kişide etkisi yoktur.
- **As:** diğer herkes desteden 1 kart çeker, atan bir daha oynar. As da öbür kartlar gibi renge ya da sayıya uymalıdır. Son kartı as olan eli hemen bitirir.
- **Tek:** elinde bir kart bırakacak kartı atarken **"Tek"** denir (masada "Tek de" düğmesi, kart atılmadan önce). Demeyen son kartını atamaz: sırası gelince kart çeker, çektiği uyarsa atabilir (yine "Tek" diyerek). "Tek" dediği herkese duyurulur ve kutusunda yazar. Asla ya da 7 ile kart çeken yeniden söyler.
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

10, as ve "Tek" ayar değildir, hep geçerlidir (kullanıcı kararı, 26.12.2026). Kaynaklar: [masa.io](https://masa.io/tr/games), [mynet.com](https://www.mynet.com/trend/pis-yedili-nasil-oynanir-kurallari-nedir-190101215817), [milliyet.com.tr](https://www.milliyet.com.tr/oyun/pis-yedili-nasil-oynanir-oyun-kurallari-ve-taktikleri-6335294), [kozla.com.tr](https://kozla.com.tr/oyunlar).

Seçilmeyen yaygın çeşitler: ilk turun sinekle başlaması (kaynakların yarısında yok; açık kartla başlamak daha sade), asla yön değiştirme.

## Yapay zekâ

Kolay: oynayabildiğinden rastgele; "Tek" demeyi üçte bir unutur. Orta: cezası yüksek kartı önce atar, valeyi sona saklar, rengi elinde en çok olana çevirir. Zor: ayrıca sıradakinin kart sayısına ve hangi renkte çektiğine bakar; az kartı kalana 7 ve 8 basar, onun olmadığı renge geçer. Ölçüm (400 oyun, el başına ceza, az iyi): Zor 19,4 – Kolay 25,4; Zor 21,3 – Orta 22,5; iki kişide Zor 13,1 – Orta 14,6. Yeni kurallarla (26.12.2026, 4 kişi, 9000 el): Zor 27,6 – Orta 28,5; 1500 el: Orta 23,8 – Kolay 33,4; iki kişide Zor 14,9 – Orta 15,9.
