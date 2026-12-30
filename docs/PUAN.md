# Güç puanı ve unvanlar

Kullanıcı isteği, 30.12.2026. Satrançtaki Elo'nun kahvehane oyunlarına uyarlanmış hali. Kod: hesap ve saklama
`apps/server/src/ratings.ts`, ortak sınırlar `packages/protocol/src/rating.ts`, ekranlar `apps/web/src/screens/rating/`.

## Hangi maç sayılır

- Yalnız çevrimiçi maçlar; karşı tarafta kimliği bilinen en az bir insan olmalı (yalnız yapay zekâya karşı oda sayılmaz).
- Güncellenmemiş uygulama kimlik göndermez: o oyuncunun puanı değişmez, rakibine yapay zekâ kadar etki eder.
- Bilgisayara karşı oyunlar kademe ve rozetlerde kalır (Çaylak, Gedikli, Masa Kurdu, Baş Köşe), güç puanına girmez.

## Hesap

- Her oyunda 1000 puanla başlanır, puan 100'ün altına inmez. Oyuncu her rakibiyle ayrı ayrı karşılaştırılır, ortalaması alınır.
- Eşli oyunda takımların ortalama puanı geçer; eşler birbiriyle karşılaştırılmaz.
- Bir maçta oynayan puan oyuna göre değişir (`GAME_SPEED`): satranç ve dama 40, kelime oyunları 32, King 28, Batak
  çeşitleri ve 3-5-8 24, Tavla/Okey/101/Perişan/Domino/Kastet 20, Pişti ve Pis Yedili 16, Papaz Kimde ve Kız Tavlası 10.
- İlk 10 maçta iki katı: yeni oyuncu yerini çabuk bulur.
- Yapay zekânın puanı sabittir (850 / 1000 / 1150 / 1250) ve sonucu dörtte bir etkiler.
- Aynı iki kişinin o günkü ilk 5 maçı tam, 10'a kadar yarım, sonrası çeyrek sayılır. Sayaç bellektedir, sunucu yeniden
  başlayınca sıfırlanır.

## Masadan kalkan

- Bitmeden kalkan, kalanlara ve kendisinden sonra kalkanlara yenilmiş sayılır. Herkes anlaşıp bıraksa da ilk kalkan kaybeder.
- Yarıda kalan partide yalnız kalkanlarla ilgili sonuçlar işlenir; kalanlar arasında puan değişmez.
- Eşi kalkan oyuncu kaybettiği için puan yitirmez.
- Parti bittiğinde bağlantısı kopuk olan ya da "Bot ile devam et" demiş olan (yerine yapay zekâ oynayan) kazanamaz ama kaybedebilir.

## Unvanlar

| Unvan | Rozet | Oyunda | Toplamda |
|---|---|---|---|
| Çırak | tabure | 1000 | 0 |
| Kalfa | sandalye | 1100 | 200 |
| Usta | koltuk | 1250 | 600 |
| Pir | taht | 1400 | 1200 |

- Toplam puan: her oyunda 1000'in üstünde kazanılanların toplamı. 1000'in altındaki oyun toplamı düşürmez.
- Puan düşünce unvan da düşer, ama ancak sınırın 20 puan altında: sınırda her maç gidip gelmesin.
- Masada o oyunun rozeti plakanın köşesinde, sayı yazmaz; dokununca puanlar. Oyuncu listesinde toplam unvanı.

## Kimlik, saklama, taşıma

- Hesap yok. Oyuncu, cihazdaki anahtardan (`king.lobby.secret`) türetilen kimliktir; anahtar yalnız sunucuya gider.
- Sunucuda tek dosya: `USAGE_DIR/puanlar.json` (kimlik → oyun puanları, maç sayısı, unvan, son gün). Ad ve adres yazılmaz.
  Önce geçici dosyaya yazılıp yer değiştirilir; okunamayan dosya silinmez, `.bozuk-…` adıyla kenara alınır.
- Başka telefona taşıma: eski telefonda 8 haneli kod alınır, yenisinde yazılır. Kod 10 dakika geçer, bir kez kullanılır;
  bir adresten saatte en çok 10 yanlış deneme. Uygulama verisi silinirse ve kod alınmadıysa puan geri gelmez.
