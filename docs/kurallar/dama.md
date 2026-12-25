# Dama

Motorun doğru kaynağı. Kod: `packages/games/src/dama/`. Oynanan: **Türk daması** (8×8, düz hareket).

## Oynanış

- 2 kişi, herkesin 16 taşı var; taşlar ikinci ve üçüncü sıraları doldurur. Beyaz başlar. Çok oyunlu maçta renkler her oyunda değişir.
- **Taş** bir kare ileri, sola ya da sağa gider; geri ve çapraz gitmez.
- Son sıraya varan taş **dama** olur. Dama her yöne (ileri, geri, sola, sağa) istediği kadar gider.
- **Alma:** taş, yanındaki (ön, sol, sağ) rakip taşın arkası boşsa üstünden atlar. Dama uzaktan da alır ve arkadaki boş karelerden istediğine iner.
- Alma **zorunludur**; birden çok yol varsa **en çok taş alan** yol oynanır (sayıca; dama ile taş farkı gözetilmez).
- Alınan taş hemen tahtadan kalkar, alış aynı taşla sürer. Dama alış sırasında geldiği yöne (180°) geri dönemez.
- Alışı son sırada biten taş dama olur; damalık o hamlede değil sonraki hamlede işe yarar.

## Bitiş

- Bütün taşları alınan ya da oynayamayan kaybeder. "Pes et" oyunu kaybettirir.
- **Berabere:** iki tarafta da tek taş kalıp (taş ya da dama) sıradaki hemen alamıyorsa (kullanıcı kararı, 26.12.2026; kaynak: [draughts.github.io](https://draughts.github.io/turkish-draughts.html)); aynı konum üç kez gelirse; 40 yarım hamle (20'şer) alışsız ve taş yürütmeden geçerse. Herkes yarım puan alır.

## Puan ve ayarlar

Kazanan 1, beraberlik yarım puan. Seçilen sayıda oyunun sonunda çok puanı olan kazanır; eşitse maç berabere.

| Ayar | Varsayılan | Seçenek |
|---|---|---|
| Kaç oyun | 1 | 3, 5 |

## Masa

Alma zorunluysa yalnız alabilen taşlar yanar. Çok alışta gidilecek kareler sırayla seçilir; tek yol varsa son kareye dokunmak yeter. Bilgisayara karşı **İpucu** var (çevrimiçinde yok).

## Yapay zekâ

Yalnız `DamaView` görür (gizli bilgi yok). Alfa-beta arama: Kolay 2 hamle derine bakar ve üç hamlede bir rastgele oynar; Orta 4 hamle; Zor 60 bin konumluk bütçeyle gidebildiği kadar. Sınır konum sayısıdır, telefon hızına göre oyun gücü değişmez.
