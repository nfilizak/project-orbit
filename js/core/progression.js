/**
 * progression.js — Seviye ve deneyim (XP) sistemi
 *
 * Saf hesaplama modülü: ekrana dokunmaz. Oyuncunun XP'sine göre
 * seviyesini ve unvanını hesaplar. Aşama 4'te genişletilecek.
 */

/** Seviyelere karşılık gelen unvanlar. */
export const RANKS = [
  { minLevel: 1,  title: "Stajyer Araştırmacı" },
  { minLevel: 3,  title: "Araştırmacı Adayı" },
  { minLevel: 5,  title: "Araştırmacı" },
  { minLevel: 8,  title: "Kıdemli Araştırmacı" },
  { minLevel: 12, title: "Baş Araştırmacı" },
];

/** Bir sonraki seviyeye geçmek için gereken XP (seviye büyüdükçe artar). */
export function xpToNextLevel(level) {
  return 100 + (level - 1) * 50;
}

/**
 * XP ekler, gerekirse seviye atlatır.
 * @returns {{ level: number, xp: number, levelsGained: number }}
 */
export function applyXp(level, xp, gainedXp) {
  let newLevel = level;
  let newXp = xp + gainedXp;
  let levelsGained = 0;
  while (newXp >= xpToNextLevel(newLevel)) {
    newXp -= xpToNextLevel(newLevel);
    newLevel += 1;
    levelsGained += 1;
  }
  return { level: newLevel, xp: newXp, levelsGained };
}

/** Seviye çubuğu için: bu seviyede toplanan XP, gereken XP ve oran (0–1). */
export function levelProgress(level, xp) {
  const needed = xpToNextLevel(level);
  return { xp, needed, ratio: Math.min(1, xp / needed) };
}

/**
 * Oyuncu istatistikleri (profil ekranı ve rozetler için).
 * @returns {{ completedCount, averageScore, bestScore, totalStars, threeStarCount }}
 */
export function computePlayerStats(state) {
  const records = Object.values(state.missions.completed);
  const scores = records.map((r) => r.score ?? 0);
  return {
    completedCount: records.length,
    averageScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    bestScore: scores.length ? Math.max(...scores) : 0,
    totalStars: records.reduce((sum, r) => sum + (r.stars ?? 0), 0),
    threeStarCount: records.filter((r) => r.stars === 3).length,
  };
}

/** Bir sonraki unvan ve ona ulaşmak için gereken seviye. Son unvandaysa null. */
export function nextRank(level) {
  return RANKS.find((rank) => rank.minLevel > level) ?? null;
}

export function rankForLevel(level) {
  let current = RANKS[0].title;
  for (const rank of RANKS) {
    if (level >= rank.minLevel) current = rank.title;
  }
  return current;
}
