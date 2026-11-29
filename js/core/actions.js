/**
 * actions.js — Oyun eylemleri
 *
 * Arayüzün oyun durumunu değiştirmek için çağırdığı yüksek seviyeli
 * işlemler: yeni kariyer başlatma, görev tamamlama, ad değiştirme vb.
 *
 * Neden ayrı bir dosya? Bir butona basıldığında olan şey (ör. görev
 * tamamlama: puan kaydet + XP ver + kredi ver + teknoloji aç + rozet
 * kontrol et) tek bir yerde tanımlı olsun. Ekranlar bu kuralları bilmez.
 *
 * Yayınlanan olaylar (bildirimler bunları dinler):
 *   career:started, mission:completed, player:levelup, achievement:unlocked
 */

import { bus } from "./event-bus.js";
import { getState, update, resetState } from "./game-state.js";
import { applyXp, rankForLevel } from "./progression.js";
import { getMissionById, getActiveMission, starsForScore } from "../systems/missions.js";
import { findNewAchievements } from "../systems/achievements.js";

export const PLAYER_NAME_MIN = 2;
export const PLAYER_NAME_MAX = 24;

/** Oyun verisi (app.js başlangıçta verir). Rozet listesi gibi veriler için. */
let gameData = null;
export function setGameData(data) {
  gameData = data;
}

/** Oyuncu adını kontrol eder. Hata varsa Türkçe mesaj, yoksa null döndürür. */
export function validatePlayerName(rawName) {
  const name = (rawName ?? "").trim();
  if (name.length < PLAYER_NAME_MIN) return `Ad en az ${PLAYER_NAME_MIN} karakter olmalı.`;
  if (name.length > PLAYER_NAME_MAX) return `Ad en fazla ${PLAYER_NAME_MAX} karakter olabilir.`;
  return null;
}

/** Kayıtlı bir kariyer var mı? (Ana menüde "Devam Et" butonu için) */
export function hasActiveCareer() {
  return Boolean(getState().player.name);
}

/**
 * Koşulu yeni sağlanan rozetleri kaydeder ve her biri için olay yayınlar.
 * Her durum değişikliğinden sonra çağrılır.
 * @returns {Array} yeni kazanılan rozetler
 */
export function awardAchievements() {
  if (!gameData?.achievements) return [];
  const earned = findNewAchievements(gameData.achievements.achievements, getState());
  if (earned.length === 0) return [];
  const now = new Date().toISOString();
  update((draft) => {
    for (const achievement of earned) draft.achievements.unlocked[achievement.id] = now;
  }, "achievements:award");
  for (const achievement of earned) bus.emit("achievement:unlocked", { achievement });
  return earned;
}

/** Eski ilerlemeyi silip yeni bir kariyer başlatır. */
export function startNewCareer(rawName) {
  const error = validatePlayerName(rawName);
  if (error) throw new Error(error);
  resetState();
  update((draft) => {
    draft.player.name = rawName.trim();
    draft.createdAt = new Date().toISOString();
  }, "career:start");
  bus.emit("career:started", { name: rawName.trim() });
}

/** Oyuncu adını değiştirir (ilerleme korunur). */
export function renamePlayer(rawName) {
  const error = validatePlayerName(rawName);
  if (error) throw new Error(error);
  update((draft) => {
    draft.player.name = rawName.trim();
  }, "player:rename");
}

/** Tüm ilerlemeyi siler. */
export function resetCareer() {
  resetState();
  bus.emit("career:reset", {});
}

/**
 * Bir görevi tamamlar ve ödülleri verir.
 * @param {string} missionId
 * @param {number} score  0–100 arası görev puanı
 * @param {Array} [missions]  görev listesi (verilmezse oyun verisinden alınır)
 */
export function completeMission(missionId, score, missions = gameData?.missions.missions) {
  const mission = getMissionById(missions, missionId);
  if (!mission) throw new Error(`Görev bulunamadı: ${missionId}`);

  let levelsGained = 0;
  const firstTime = !getState().missions.completed[missionId];

  update((draft) => {
    const previous = draft.missions.completed[missionId];
    const best = Math.max(score, previous?.score ?? 0);
    // Görev tekrar oynanırsa en yüksek puan saklanır, ödül sadece ilk seferde verilir.
    draft.missions.completed[missionId] = {
      score: best,
      stars: starsForScore(best),
      completedAt: new Date().toISOString(),
    };

    if (firstTime) {
      const rewards = mission.rewards ?? {};
      const result = applyXp(draft.player.level, draft.player.xp, rewards.xp ?? 0);
      draft.player.level = result.level;
      draft.player.xp = result.xp;
      draft.player.credits += rewards.credits ?? 0;
      levelsGained = result.levelsGained;
      for (const techId of rewards.unlocks ?? []) {
        if (!draft.research.unlocked.includes(techId)) draft.research.unlocked.push(techId);
      }
    }

    draft.missions.currentId = getActiveMission(missions, draft.missions.completed)?.id ?? null;
  }, "mission:complete");

  const state = getState();
  bus.emit("mission:completed", { mission, score, stars: starsForScore(score), firstTime, rewards: firstTime ? mission.rewards : null });
  if (levelsGained > 0) {
    bus.emit("player:levelup", { level: state.player.level, levelsGained, rank: rankForLevel(state.player.level) });
  }
  awardAchievements();
}
