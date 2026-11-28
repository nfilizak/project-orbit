/**
 * actions.js — Oyun eylemleri
 *
 * Arayüzün oyun durumunu değiştirmek için çağırdığı yüksek seviyeli
 * işlemler: yeni kariyer başlatma, görev tamamlama vb.
 *
 * Neden ayrı bir dosya? Bir butona basıldığında olan şey (ör. görev
 * tamamlama: puan kaydet + XP ver + kredi ver + teknoloji aç) tek bir
 * yerde tanımlı olsun. Ekranlar bu kuralları bilmek zorunda kalmasın.
 */

import { bus } from "./event-bus.js";
import { getState, update, resetState } from "./game-state.js";
import { applyXp } from "./progression.js";
import { getMissionById, getActiveMission, starsForScore } from "../systems/missions.js";

export const PLAYER_NAME_MIN = 2;
export const PLAYER_NAME_MAX = 24;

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

/**
 * Bir görevi tamamlar ve ödülleri verir.
 * @param {string} missionId
 * @param {number} score  0–100 arası görev puanı
 * @param {Array} missions  data.missions.missions
 */
export function completeMission(missionId, score, missions) {
  const mission = getMissionById(missions, missionId);
  if (!mission) throw new Error(`Görev bulunamadı: ${missionId}`);

  let levelsGained = 0;
  const firstTime = !getState().missions.completed[missionId];

  update((draft) => {
    const previous = draft.missions.completed[missionId];
    // Görev tekrar oynanırsa en yüksek puan saklanır, ödül sadece ilk seferde verilir.
    draft.missions.completed[missionId] = {
      score: Math.max(score, previous?.score ?? 0),
      stars: starsForScore(Math.max(score, previous?.score ?? 0)),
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

  bus.emit("mission:completed", { missionId, score, firstTime });
  if (levelsGained > 0) bus.emit("player:levelup", { level: getState().player.level, levelsGained });
}
