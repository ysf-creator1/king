# Kız tavlası

**Pasif** (kullanıcı kararı, 26.12.2026): kodu ve testleri durur, uygulamada görünmez. Geri açma: `apps/web/src/games/catalog.ts`.

2 kişi. Anadolu'da oynanan, tavlanın en basit biçimi; tamamen şansa dayalı.
Kaynak: [Ludii, "Kiz Tavlasi"](https://ludii.games/details.php?keyword=Kiz%20Tavlasi) (Dr. Fatih Parlak, kişisel görüşme, 2020).
Yazılı kaynak az; kaynakta açık olmayan noktalar aşağıda "Varsayılan olarak seçilenler"de.

## Diziliş

Her oyuncunun 15 pulu kendi evinde üst üste (kapalı) başlar:
1, 2 ve 3. hanelerde ikişer, 4, 5 ve 6. hanelerde üçer.

## Oyun

- Oyuncular sırayla iki zar atar, sonra pullarını kendileri oynar: zarın sayısındaki haneye dokunulur.
  Oynanamayan zar boşa gider ve sıra kendiliğinden geçer.
- **Açma:** Her zar, kendi sayısındaki haneden bir kapalı pulu açar. Çift gelirse o hanedeki
  kapalı pulların hepsi açılır (çift tek kez sayılır). O hanede kapalı pul yoksa zar boşa gider.
- **Toplama:** Bütün pullar açılınca aynı yolla toplanır: zarın sayısındaki haneden bir pul;
  çiftte o hanenin hepsi.
- Kırma ve kapı yoktur.
- Bütün pullarını ilk toplayan oyunu alır.

## Sayı ve maç

| Ayar | Seçenekler | Varsayılan |
|---|---|---|
| Maç kaç sayı (`matchTo`) | 1, 3, 5 | 3 |
| Mars (`mars`): rakip hiç pul toplamadan bitirene 2 sayı | açık / kapalı | açık |

## Varsayılan olarak seçilenler (kaynakta yok)

- Bir atışta son kapalı pul ilk zarla açılırsa ikinci zar toplamaya geçer.
- Çift zar o haneyi bütünüyle açar ya da toplar; dört kez oynanmaz.
- İlk oyunu kimin başlatacağı kurayla; sonraki oyunlarda sırayla.
- Mars (2 sayı) ve maç sayısı Tavla ile aynı mantıkta eklendi.

## Yapay zekâ

Oyunda gerçek bir seçim olmadığı için seviye yoktur (seviye seçimi gösterilmez); bot zarı atar ve ilk oynanabilen zarı oynar. Sonuç tamamen şanstır.
