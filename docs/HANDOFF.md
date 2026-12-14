# King (Rıfkı) — Claude Code teslim paketi

> Bu dosya ilk teslim paketinin README'sidir (tarihsel). Güncel bilgi için kökteki `README.md` ve `CLAUDE.md`.

Bu klasör, uygulamayı geliştirecek Claude Code oturumu için hazırlandı.

## İçindekiler

```
CLAUDE.md                 Claude Code'un her oturumda okuyacağı proje kuralları
docs/SPEC.md              Ürün, mimari, ekranlar, aşamalar, kabul ölçütleri
docs/KURALLAR.md          Kurallar, puanlama, masa ayarları, test listesi, kaynaklar
docs/AI.md                Zorluk seviyeleri, gizli bilgi yasağı, Koç
docs/TASARIM.md           Ekran listesi, renkler/fontlar, yelpaze el, 5 deste, UX ilkeleri
design/screens/*.png      Ekran görüntüleri (01–11; 99 eski taslak)
design/source/*.dc.html   Tasarım kaynak dosyaları (değer okumak için)
```

## Nasıl kullanılır

1. Yeni, boş bir klasör aç; bu paketin içeriğini oraya kopyala (CLAUDE.md kökte olsun).
2. O klasörde Claude Code'u başlat.
3. İlk mesaj olarak şunu yapıştır:

> CLAUDE.md ve docs/ altındaki dört belgeyi oku, design/screens altındaki görsellere bak. Önce bana anladığın mimariyi ve M0–M6 planını kısaca özetle, açık soruları sor. Onaylarsam M0 ile başla; her aşama sonunda testleri çalıştırıp durumu raporla.

İpucu: Kurallar çok önemli olduğu için M1'de (oyun motoru) arayüze geçmeden önce testlerin hepsinin yeşil olduğundan emin ol.
