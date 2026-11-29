/**
 * achievements.js — Başarı rozetleri mantığı
 *
 * Rozetler data/achievements.json dosyasında tanımlıdır. Her rozetin bir
 * koşulu vardır (ör. "m02 görevini tamamla", "10 yıldız topla").
 * Bu modül sadece koşulları kontrol eder; rozeti kaydetmek ve bildirim
 * göstermek core/actions.js ve arayüzün işidir.
 *
 * Yeni bir koşul türü eklemek için CONDITION_CHECKS'e bir satır eklemek yeterli.
 */

import { computePlayerStats } from "../core/progression.js";

/** Koşul türü → kontrol fonksiyonu. stats: computePlayerStats() çıktısı. */
const CONDITION_CHECKS = {
  missionCompleted: (c, state) => Boolean(state.missions.completed[c.missionId]),
  missionsCompleted: (c, state, stats) => stats.completedCount >= c.count,
  bestScore: (c, state, stats) => stats.bestScore >= c.min,
  starsTotal: (c, state, stats) => stats.totalStars >= c.min,
  level: (c, state) => state.player.level >= c.min,
  techCount: (c, state) => state.research.unlocked.length >= c.min,
  credits: (c, state) => state.player.credits >= c.min,
};

export const SUPPORTED_CONDITIONS = Object.keys(CONDITION_CHECKS);

/** Tek bir rozetin koşulu sağlanıyor mu? */
export function isAchievementEarned(achievement, state, stats = computePlayerStats(state)) {
  const check = CONDITION_CHECKS[achievement.condition?.type];
  return check ? check(achievement.condition, state, stats) : false;
}

/** Koşulu sağlanmış ama henüz kaydedilmemiş rozetler. */
export function findNewAchievements(achievements, state) {
  const stats = computePlayerStats(state);
  const owned = state.achievements?.unlocked ?? {};
  return achievements.filter((a) => !owned[a.id] && isAchievementEarned(a, state, stats));
}

/**
 * Rozet için ilerleme bilgisi (profil ekranında çubuk göstermek için).
 * @returns {{ current: number, target: number } | null}  sayılabilir koşul değilse null
 */
export function achievementProgress(achievement, state, stats = computePlayerStats(state)) {
  const c = achievement.condition;
  const pairs = {
    missionsCompleted: [stats.completedCount, c.count],
    bestScore: [stats.bestScore, c.min],
    starsTotal: [stats.totalStars, c.min],
    level: [state.player.level, c.min],
    techCount: [state.research.unlocked.length, c.min],
    credits: [state.player.credits, c.min],
  };
  const pair = pairs[c.type];
  return pair ? { current: Math.min(pair[0], pair[1]), target: pair[1] } : null;
}
