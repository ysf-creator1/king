# Test oyuncuları: sonuçlar

Üç farklı karakterde yardımcı ajan, derlenmiş uygulamayı telefon boyutunda kullanır (`docs/OYUNHANE.md` → "Üç test oyuncusu"). Bu bir simülasyondur; gerçek kişilerin denemesinin yerini tutmaz.

## 1. tur: Aşama 2 sonunda (17.12.2026; King, çevrimiçi, davet)

Engelleyen bulgu yok. Üç oyuncu da bütün görevlerini tamamladı.

| Oyuncu | Bulgu | Önem | Ne yapıldı |
|---|---|---|---|
| Nuri, 67 | Yazı boyutu uygulamadan ayarlanamıyor | zorluyor | Ayarlar → Yazı boyutu eklendi |
| Nuri, 67 | Bazı yazılar küçük | zorluyor | Alt sınır 13 px'e çekildi |
| Elif, 24 | Derste iki dokunuş gerektiği belli değil | zorluyor | Ders ipuçları yeniden yazıldı |
| Elif, 24 | Derste açıklanmayan terimler | zorluyor | 5. dersin dili sadeleşti |
| Elif, 24 | Masada iki "Deniz" olabiliyor | zorluyor | Yapay zekâ adları oyuncularınkiyle çakışmıyor |
| Kemal, 41 | Bağlantısı kopan oyuncu diğer ekranda hemen belli olmuyor | zorluyor | Sunucu kopuşu en geç 20 saniyede fark ediyor (önce 40); koltukta "Bağlantı koptu" yazıyor |
| Kemal, 41 | Çevrimiçi odada seçilen masa kuralları görünmüyor | küçük | Bekleme ekranında standarttan farklı ayar sayısı yazıyor |
| Kemal, 41 | Hesap tut'ta "Geri al" yenilemeden sonra kapalı | küçük | Değişmedi: eski el satırına dokunup düzeltilebiliyor |

Kemal ayrıca 11 elin ve 6 ellik hesabın puanını elle doğruladı; yanlış puan ya da kural ihlali bulmadı.

## 2. tur: Aşama 6 sonunda (18.12.2026; Okey, 101, Batak, Tavla, çevrimiçi Tavla ve Batak)

Engelleyen bulgu yok. Elif ve Nuri bütün görevlerini, Kemal dört görevin üçünü tamamladı. Kemal'in elleri 101'de açmaya yetmediği için açma ve işleme denenemedi.
Kemal bütün Batak ellerini (üç ayar düzeni: ihaleli tekli, eşli, koz maça) ve Tavla hamlelerini kendi kural hesabıyla karşılaştırdı: kural ya da puan hatası yok. Kopan oyuncu diğer ekranda 19 sn'de görünüyor.

| Oyuncu | Bulgu | Önem | Ne yapıldı |
|---|---|---|---|
| Elif, Nuri | Kart ilk dokunuşta yalnız kalkıyor; "tekrar dokun" ekranda yazmıyor | zorluyor | Seçili kart varken durum satırında "Oynamak için karta bir daha dokun" |
| Elif | Batak ihalesinde sayının ne olduğu yazmıyor | zorluyor | "İhale sende: kaç el alacağını söyle ya da geç" |
| Elif | Batak'ta "el" iki anlamda | zorluyor | Üst çubuk "Dağıtım 1/10" oldu; "el" yalnız alınan el |
| Elif, Nuri | Tavla'da kırık pul fark edilmiyor; "oynayacak yer yok" nedeni yok | zorluyor | "Kırık pulun var: önce ortadaki şeritteki pula dokun"; "kırık pulun rakibin evine giremiyor" |
| Elif, Nuri | Tavla'da bilgisayarın ne attığı, ne yaptığı görünmüyor | zorluyor | Durum satırı: "Mert 5-3 attı, pulunu kırdı. Sıra sende: zar at" |
| Nuri | Tavla haneleri dar (≈ 24 px) | zorluyor | Pul seçilince gidebileceği yerler büyük düğme olarak da çıkar ("4. haneye (2)", "Topla (6)") |
| Nuri | Batak "Son el" kısa ve kimin aldığı yok | zorluyor | 4,5 sn kalır, "Son eli Ayşe aldı" yazar |
| Nuri, Kemal | 101 "Yine de at" uyarısı kayboluyor, nedeni yazmıyor | zorluyor | Durum satırında kalır: "Bu taş pere işliyor: atarsan 101 ceza" |
| Nuri | 101 el sonunda +202'nin nedeni yok | zorluyor | "Sen açamadın: +202" ve "Az puan iyidir" satırı |
| Elif | Tavla davet bağlantısı "Oda kur: King" sayfası açıyor | zorluyor | Bağlantı oyunu taşır (`oyun=`); davetle gelince "Davet: Tavla odasına katıl", oda kurma gizli |
| Kemal | Bağlantısı kopan oyuncunun kendi ekranında uyarı yok | zorluyor | İnternet gidince hemen "Bağlantı koptu, yeniden bağlanılıyor…" ve yeniden bağlanma |
| Elif | "Sen 6-6 attı", "Sen hiç el alamadı" | küçük | Oyuncunun kendisi için ayrı metinler ("6-6 attın", "Hiç el alamadın") |
| Elif | Pasif "Katıl" düğmesi basılabilir görünüyor | küçük | Pasif ana düğme gri |
| Elif | Tavla'da "Boş koltuklara yapay zekâ" garip | küçük | İki kişilik oyunda gizli |
| Elif | Gizlilik metni Tavla'da "kartlar" diyor | küçük | "hamlelerin" |
| Nuri | Kurallar sayfasında Geri düğmesi kayıp gidiyor | küçük | Başlık ve Geri üstte sabit |
| Kemal | Takma ad, Masa ayarlarına gidip dönünce siliniyor | küçük | Yazılan ad korunuyor |
| Kemal, Elif | "−6" ile "-6" farklı | küçük | Hepsi "−6" |
| Kemal | Koz maçada "ihaleyi düşünüyor" | küçük | "sözünü düşünüyor" |
| Elif | Okey kurallarında "per", "küt" tanımsız | küçük | Kurallarda per, küt ve sahte okey açıklandı (101 de) |
| Nuri | Masadan kalk oyun sayfasına götürüyor | küçük | Değişmedi: oyun sayfasında "Devam et" ve kurallar var |
| Nuri | Ana ekranda yalnız son oyunun "Devam et"i | küçük | Altında "Yarım kalan öbür oyunlar" düğmeleri |
| Kemal | Eşli seçilince en düşük ihale 8'e geçmiyor; koz maçada "En düşük ihale" görünüyor | küçük | Eşli 8'e çeker, koz maçada satır gizli |
| Kemal | Çevrimiçi ayarlarda "Bilgisayarın seviyesi" de görünüyor | küçük | Oda kurarken masa ayarlarında yalnız kurallar |
| Kemal | 101'de masadaki perlerde okeyin yerine geçtiği taş okunmuyor | küçük | Ekran okuyucu "okey, … yerine" der |
