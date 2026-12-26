# Word Race

Kelime Yarışı'nın İngilizcesi (26.12.2026, kullanıcı isteği). Kurallar, puan, süre, ipucu, çevrimiçi (100 kişiye kadar) ve botlar [Kelime Yarışı](kelimeyarisi.md) ile aynıdır; motor ortaktır (`packages/games/src/kelimeyarisi/race.ts`). Kod: `packages/games/src/wordrace/`. Burada yalnız farklar yazar.

## Farklar

- Kelimeler, kategori ve seviye adları İngilizcedir. Düğmeler ve kurallar Türkçe kalır.
- **Türkçe anlam:** kelimeyi bulan hemen görür, öbürleri kelime açılınca. Anlam cevabı ele verdiği için bulmayana ağdan gitmez.
- Tek kelime 3–11 harf, iki kelimeli söz (ice cream, give up) 5–12 harf. Yazım Amerikan İngilizcesidir (color, neighbor).

## Seviyeler

| Ad | Kime |
|---|---|
| Kids | Çocuklar: hayvanlar, renkler, oyuncaklar, okul gibi ilk kelimeler (yaklaşık 400) |
| A1 Beginner, A2 Elementary | İngilizceye yeni başlayanlar |
| B1 Intermediate, B2 Upper-Intermediate | Orta düzey |
| C1 Advanced | İleri düzey |

Bir kelime tek seviyededir. "Mixed" Kids ile başlar, C1 ile biter. Birden çok seviye seçilebilir (ör. Kids + A1).

## Kategoriler

Animals, Food & Drink, Nature & Weather, Home & Clothes, People & Health, Feelings & Character, Jobs & Money, School & Language, Science & Technology, Travel & City, Sports & Games, Music/Film/Art, Actions, Verb Forms, Describing Words, Adverbs, Pronouns & Questions, Prepositions, Linking Words, Life & Society, Time & Numbers, Countries & Cities, Phrases.

**Dil bilgisi kelimeleri (26.12.2026, kullanıcı isteği):** İngilizcede edat, zamir, zarf ve bağlaç Türkçedeki gibi ek değil, ayrı kelimedir; oyun İngilizce öğrenmek için de kullanılacak.

- Pronouns & Questions: zamirler, iyelikler, soru kelimeleri, miktar kelimeleri (she, their, where, some).
- Prepositions: edatlar. İki harfli edatlar (in, on, at, by) tek başına sorulamaz; kalıp içinde geçer (at home, on foot, by bus).
- Linking Words: bağlaçlar. Adverbs: zarflar.
- Verb Forms: yardımcı fiiller ve düzensiz fiillerin geçmiş hâlleri; anlamın sonunda fiilin kendisi yazar: went → "gitti (go)".

## Kelime listesi

`scripts/word-race-words.txt`: 9 375 kelime, kategorisi, seviyesi ve Türkçesiyle. `node scripts/word-race.mjs` denetler (uzunluk, tekrar, anlam) ve `wordrace/puzzles.ts`'i yazar. Aynı harflerden kurulan iki kelimenin (who / how) ikisi de sorulur ve ikisi de doğru sayılır; yalnız ikili sözlerde kolay olan sorulur (9 335 soru). Kaynaklar: `packages/games/src/words/KAYNAK.md`.
