# Perişan

Motorun doğru kaynağı. Kod: `packages/games/src/perisan/`. Taşlar, okey, per ve bitiş [Okey](okey.md) ile aynı; puan ceza usulüdür (az olan iyi).

## Masa ve oynanış

- 4 kişi, 106 taş, gösterge ve okey Okey'deki gibi. Başlayan 15, diğerleri 14 taş alır; başlayan her elde sağa geçer.
- Sıra gelen ortadan ya da solundakinin attığı taştan çeker, bir taş atar.
- **Bitiş:** 15 taştan biri ortaya kapatılır, kalan 14 taşın hepsi perdedir (seri ya da küt) ya da 7 çifttir.

## Puan

**Çarpan:** okey siyah ya da kırmızıysa ×10, sarı ya da maviyse ×5.

| Olay | Yazılan |
|---|---|
| Eli bitiren | −100 |
| Bitmeyenler | Pere girmemiş taşların sayı toplamı × çarpan |
| Okey atarak ya da yedi çiftle bitiş (ikisi birden de) | Biten −200, rakip cezaları 2 kat |
| Bitmeyen çifte gidiyordu | Cezası ayrıca 2 kat (renk çarpanından ayrı; okey/çift bitişinde 4 kat) |
| Göstergenin eşini gösteren | Siyah/kırmızı okeyde −100, sarı/mavide −50 (hemen) |

- **Pere girmemiş taş:** elin en az ceza yazan dizilişi otomatik bulunur: perlere göre kalanlar ile çiftlere göre kalanlardan toplamı küçük olan yazılır. Oyuncunun ıstakayı nasıl dizdiğine bakılmaz.
- **Çifte gitmek** (kullanıcı, 22.12.2026): çiftlere göre dizilişte dışarıda kalanların toplamı perlere göre dizilişten açıkça küçükse (eşitlikte per) oyuncu çifte gidiyor sayılır ve cezası iki katı yazılır. Bitişin katıyla üst üste biner. Yedi çifti tamam ama açamamış oyuncu 2000 (bitiş katlıysa 4000). Masada kendi plakamda "çift ×2" yazar; botlar bunu hesaba katar.
- Elde kalan okey ve sahte okey, okeyin sayısı kadar yazılır.
- Eli bitmiş ama açamamış oyuncu (okey atmak ya da taş çekmek için bekliyor) düz 1000 yazar; okeyle ya da çiftle bitişte o da 2 kat (2000).
- **Gösterge:** göstergenin eşi elinde olan, kendi sırasında, elin herhangi bir anında (yalnız ilk turda değil) bir kez gösterir.
- Ortadaki taş biter ve kimse açamazsa el pat olur: kimse ceza almaz, gösterge ödülü geri alınır, el aynı başlayanla tekrar oynanır ve sayılmaz.
- El bitince herkesin taşları masada 3 saniye açık kalır (cezalı taşlar işaretli), sonra puan tablosu gelir.
- El bitince herkesin cezalı taşları özet ekranında açılır.

## Oyun sonu

Seçilen sayıda el oynanır (varsayılan 11, 1–99 arası serbest). Sonunda toplamı en az olan kazanır.

## Eşli

Karşılıklı oturanlar eştir; takım puanı iki eşin toplamıdır, en az takım kazanır. **Bitenin eşine ceza yazılmaz.** Çevrimiçi odada oyuncular oyun başlamadan boş koltuklardan birine geçerek eşini seçer.

## Masa ayarları

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Oyun türü | Tekli | Eşli |
| Kaç el | 11 | 1–99 (5, 7, 11 hızlı seçenek) |

Kullanıcının tarifi dışında seçilen varsayılanlar (21.12.2026): ceza en iyi dizilişten hesaplanır; 1000 cezası da okey/çift bitişinde 2 kat yazılır; pat elde gösterge ödülü geri alınır ve aynı oyuncu yeniden başlar.

## Yapay zekâ

Yalnız `PerisanView` görür. Kolay: pere girmeyen taşlardan rastgele atar, göstergeyi unutabilir. Orta: Okey'in el değerlendirmesine ek olarak elde kalırsa çok ceza yazacak büyük tek taşları önce atar. Zor: cezayı ortadaki taş azaldıkça daha çok tartar, sağındakinin topladığı taşlara yakın taşı atmaz ve en iyi altı aday arasında sonraki çekişte elin ne kadar ilerleyeceğine bakar (Okey'deki gibi). 22.12.2026 ölçümü (150 maç, 3 el): Zor 71 080, Orta 74 815 ceza (%5 az); fark küçük, Perişan şansa çok bağlı. Ölçüm (11 el, iki iki): 300 oyunda Zor 185 el / ortalama 43 puan, Kolay 89 el / 195 puan; 400 oyunda Zor 75, Orta 85 puan.
