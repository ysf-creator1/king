# Kelime Dizmece

Motorun doğru kaynağı. Kod: `packages/games/src/kelimedizme/`, sözlük `packages/games/src/words/`. Harfleri 15×15 tahtaya kelime olarak dizme oyunu; tahta düzeni, adı ve görünüşü özgündür.

## Oynanış

- 2, 3 ya da 4 kişi (varsayılan 2). Herkesin 7 harfi olur, koydukça torbadan tamamlanır.
- İlk kelime ortadaki yıldızdan geçer. Sonrakiler yerdeki harflere değer; harfler tek sırada ve boşluksuz olur; oluşan **her** kelime sözlükte olmalıdır.
- Geçersiz kelime oynanamaz (ceza ve itiraz yok); puan dizerken görünür.
- Joker istenen harf olur, puanı sıfırdır.
- Torbada en az 7 harf varken istenen harfler değiştirilir, sıra geçer. Pas geçilebilir.
- **İpucu** (yalnız bilgisayara karşı) bulduğu kelimeyi tahtaya dizer. Yazılacak kelime yoksa "Harf değiştir" panelini önerdiği harfler seçili açar; torbada 7'den az harf kaldıysa pas geçilebileceğini söyler.

## Puan

- Harf puanları toplanır; H2/H3 harfi, K2/K3 bütün kelimeyi 2 ya da 3 katına çıkarır (yalnız üstüne ilk harf konduğunda).
- Yedi harfi birden koymak +50.
- **Bitiş:** torba boşken biri harflerini tüketince. Herkes elinde kalanı düşer, bitiren onları alır. Herkes art arda ikişer kez puansız geçerse de biter.

## Ayarlar

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Oyun uzunluğu | Tam (100 harf) | Kısa (yarı torba) |

## Sözlük

Zemberek'in kök listesinden (Apache 2.0) üretilir: 34 399 kelime, yaklaşık 77 KB. Yalın adlar, sıfatlar ve mastarlar geçer; ekli biçimler, özel adlar ve kısaltmalar geçmez. Düzeltme işaretli harfler (â, î, û) işaretsiz sayılır. Kaynak ve lisans: `packages/games/src/words/KAYNAK.md`. Yeniden üretmek: `node scripts/sozluk.mjs <kaynak klasörü>`.
Sözlük ayrı dosyadır; yalnız bu oyun açılınca yüklenir ve çevrimdışı önbellektedir.

## Yapay zekâ

Yalnız `KelimeDizmeView` görür. Bütün geçerli dizilişleri bulur (en çok 19 ms). Zor: puana ek olarak elde kalan harflerin dengesini tartar. Orta: seyrek kelimeleri bilmez, en iyilerin biraz altından seçer. Kolay: kısa, bilinen kelimeler. Ölçümde ortalama puanlar: Zor–Orta 470–220, Orta–Kolay 380–170.
