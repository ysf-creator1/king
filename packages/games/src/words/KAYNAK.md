# Sözlüğün kaynağı

`data.ts` dosyası `scripts/sozluk.mjs` ile üretildi.

- **Kelime kökleri:** [Zemberek-NLP](https://github.com/ahmetaa/zemberek-nlp) `master-dictionary.dict` ve `non-tdk.dict`, Apache License 2.0 (metin: `LICENSE-zemberek.txt`). Değişiklikler: özel adlar, kısaltmalar, çok kelimeli maddeler ve kaba kelimeler çıkarıldı; düzeltme işaretleri kaldırıldı (kâğıt → kağıt); `-lık`, `-lı`, `-sız`, `-cı`, `-ma`, `-ış` türevleri eklendi.
- **Süzgeç:** Türevlerin gerçekten kullanıldığı [hunspell-tr](https://github.com/tdd-ai/hunspell-tr) (MPL-2.0) listesiyle denetlendi; o listeden kelime kopyalanmadı.
- **Yarış soruları:** `scripts/yaris-kelimeleri.txt` elle seçildi ve kategorilendi. Aday ararken [Turkce-Kelime-Listesi](https://github.com/CanNuhlar/Turkce-Kelime-Listesi) (lisansı belirtilmemiş; TDK yazım kılavuzundan) ve seviye için altyazı sıklık listesi [FrequencyWords](https://github.com/hermitdave/FrequencyWords) okundu; iki dosya da depoda değildir.
- **Word Race kelimeleri:** `scripts/word-race-words.txt`; kelimeler, kategoriler ve Türkçe anlamlar bu proje için yazıldı. Seviyeler ve eksik kelimeler [CEFR-J Wordlist 1.5](https://github.com/openlanguageprofiles/olp-en-cefrj) ile karşılaştırıldı (The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies; kaynak gösterilerek serbest). Aynı harflerden kurulan öbür cevaplar ENABLE kelime listesinden (kamu malı) seçildi, çok seyrek olanlar FrequencyWords sıklığıyla elendi. Bu dosyalar depoda değildir.
