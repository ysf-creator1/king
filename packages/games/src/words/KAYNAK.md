# Sözlüğün kaynağı

`data.ts` dosyası `scripts/sozluk.mjs` ile üretildi.

- **Kelime kökleri:** [Zemberek-NLP](https://github.com/ahmetaa/zemberek-nlp) `master-dictionary.dict` ve `non-tdk.dict`, Apache License 2.0 (metin: `LICENSE-zemberek.txt`). Değişiklikler: özel adlar, kısaltmalar, çok kelimeli maddeler ve kaba kelimeler çıkarıldı; düzeltme işaretleri kaldırıldı (kâğıt → kağıt); `-lık`, `-lı`, `-sız`, `-cı`, `-ma`, `-ış` türevleri eklendi.
- **Süzgeç:** Türevlerin gerçekten kullanıldığı [hunspell-tr](https://github.com/tdd-ai/hunspell-tr) (MPL-2.0) listesiyle denetlendi; o listeden kelime kopyalanmadı.
- **Yarış soruları:** `scripts/yaris-kelimeleri.txt` elle seçildi ve kategorilendi. Aday ararken [Turkce-Kelime-Listesi](https://github.com/CanNuhlar/Turkce-Kelime-Listesi) (lisansı belirtilmemiş; TDK yazım kılavuzundan) ve seviye için altyazı sıklık listesi [FrequencyWords](https://github.com/hermitdave/FrequencyWords) okundu; iki dosya da depoda değildir.
