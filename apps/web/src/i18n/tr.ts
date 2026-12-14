/**
 * Bütün arayüz metinleri burada. Bileşenlerde Türkçe metin yazma; buradan al.
 * Başka dil eklenirse aynı şekle (`Strings`) uyan yeni bir dosya yeterli.
 */
export const tr = {
  app: {
    name: "King",
    tagline: "Rıfkı · 4 oyuncu · 20 el",
    offlineBadge: "İnternetsiz oynanır",
    settings: "Ayarlar",
    comingSoon: "Yakında",
  },
  menu: {
    continueTitle: "Kaldığın yerden devam et",
    vsComputer: "Bilgisayara karşı oyna",
    vsComputerHint: "Kolay · Orta · Zor · Ekstra zor rakipler",
    tutor: "Eğitici mod",
    tutorHint: "Önerilen kart ve nedeni, 52 kart takibi, dersler",
    scorekeeper: "Hesap tut",
    scorekeeperHint: "Masada oynadığınız oyunun puanını tut, görsel olarak paylaş",
    rules: "Kurallar",
    stats: "İstatistik",
    achievements: "Başarımlar",
  },
  suits: {
    S: "Maça",
    H: "Kupa",
    D: "Karo",
    C: "Sinek",
  },
} as const;

export type Strings = typeof tr;
