# Domino

Motorun doğru kaynağı. Kod: `packages/games/src/domino/`. 0–6 arası 28 taşlık takım.

## Oynanış

- 2, 3 ya da 4 kişi (varsayılan 4), herkese 7 taş.
- İlk eli en büyük çifti olan o çiftle açar (hiç çift yoksa benek toplamı en büyük taş). Sonraki elleri önceki eli kazanan, istediği taşla açar.
- Sırası gelen, zincirin iki ucundan birine aynı sayılı ucu değecek bir taş koyar.
- **Çekmeli** (varsayılan): uyan taşı olmayan, uyan gelene kadar desteden çeker. Deste bitince ya da ayar kapalıysa pas geçer. Dört kişide 28 taşın hepsi dağıtılır, deste kalmaz.
- Uyan taşı olan çekemez, pas geçemez.

## Puan

- Taşını bitiren, rakiplerin elindeki benekleri toplar.
- Kimse oynayamazsa oyun kapanır: elinde en az benek olan, öbürlerinin beneklerini alır; en azda rakipler eşitse kimse puan almaz.
- Hedefe ulaşan ilk oyuncu maçı kazanır.

## Ayarlar

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Hedef puan | 101 | 50, 151 |
| Çekmeli | Açık | Kapalı |
| Eşli | Kapalı | Açık: 4 kişide karşılıklı eşler, puan ortak; eşin taşları sayılmaz |

## Yapay zekâ

Yalnız `DominoView` görür. Kolay: uyan taşlardan rastgele. Orta: çiftleri ve ağır taşları önce çıkarır, elini çeşitli tutar. Zor: pas geçen ve çeken oyuncunun hangi sayıları tutmadığını hatırlar, bilinmeyen taşları buna göre 70 kez dağıtıp el sonunu dener. Ölçüm: Zor–Orta 91–57 maç, Orta–Kolay 166–132, iki kişide Zor–Orta 90–60.
