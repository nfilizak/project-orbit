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
import { computeReport } from "../systems/mission-runner.js";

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

// ---------- Görev oynanışı (Aşama 5) ----------

/** Bir görevi başlatır (veya baştan başlatır). */
export function startMission(missionId, firstStageId) {
  update((draft) => {
    draft.missions.inProgress = { missionId, stageId: firstStageId, results: {}, startedAt: new Date().toISOString() };
  }, "mission:start");
  bus.emit("mission:started", { missionId });
}

/** Devam eden görevin bir alıştırma sonucunu kaydeder. */
export function saveTaskResult(task, result) {
  update((draft) => {
    if (!draft.missions.inProgress) return;
    draft.missions.inProgress.results[task.id] = { ...result, graded: task.graded !== false };
    // Puansız seçimler oyuncu bilgisine yazılabilir (ör. uzmanlık alanı)
    if (task.setsPlayer && typeof result.value === "string") draft.player[task.setsPlayer] = result.value;
  }, "mission:task");
}

/** Devam eden görevde başka bir aşamaya geçer. */
export function setMissionStage(stageId) {
  update((draft) => {
    if (draft.missions.inProgress) draft.missions.inProgress.stageId = stageId;
  }, "mission:stage");
}

/** Devam eden görevi bırakır (ilerleme silinir). */
export function abandonMission() {
  update((draft) => {
    draft.missions.inProgress = null;
  }, "mission:abandon");
}

/**
 * Devam eden görevi bitirir: raporu hesaplar, görevi tamamlar, ödülleri verir.
 * @returns {object} rapor { criteria, total, stars, missionId, firstTime }
 */
export function finishMission(content) {
  const progress = getState().missions.inProgress;
  if (!progress || progress.missionId !== content.missionId) throw new Error("Devam eden görev yok.");
  const report = computeReport(content, progress.results);
  const firstTime = !getState().missions.completed[content.missionId];
  update((draft) => {
    draft.missions.inProgress = null;
    draft.missions.lastReport = { ...report, missionId: content.missionId, firstTime, finishedAt: new Date().toISOString() };
  }, "mission:finish");
  completeMission(content.missionId, report.total);
  return getState().missions.lastReport;
}

// ---------- Hangar (Aşama 7) ----------

export const HANGAR_LIMIT = 12;

/** Tasarım adını kontrol eder. */
export function validateDesignName(rawName) {
  const name = (rawName ?? "").trim();
  if (name.length < 2) return "Tasarım adı en az 2 karakter olmalı.";
  if (name.length > 30) return "Tasarım adı en fazla 30 karakter olabilir.";
  return null;
}

/**
 * Bir tasarımı hangara kaydeder. Aynı adda tasarım varsa üzerine yazar.
 * @param {string} name
 * @param {object} design  spacecraft.js tasarım biçimi
 * @param {object} summary summarizeDesign() çıktısı (liste için özet bilgiler)
 */
export function saveSpacecraft(rawName, design, summary) {
  const error = validateDesignName(rawName);
  if (error) throw new Error(error);
  const name = rawName.trim();
  const list = getState().hangar.spacecraft;
  const existing = list.find((s) => s.name.toLocaleLowerCase("tr-TR") === name.toLocaleLowerCase("tr-TR"));
  if (!existing && list.length >= HANGAR_LIMIT) throw new Error(`Hangar dolu (en fazla ${HANGAR_LIMIT} tasarım). Önce bir tasarımı sil.`);
  const record = {
    id: existing?.id ?? `sc-${Date.now().toString(36)}`,
    name,
    design,
    savedAt: new Date().toISOString(),
    unitsU: summary.unitsU,
    massKg: Math.round(summary.totalMassKg * 1000) / 1000,
    cost: summary.totalCost,
  };
  update((draft) => {
    const i = draft.hangar.spacecraft.findIndex((s) => s.id === record.id);
    if (i >= 0) draft.hangar.spacecraft[i] = record;
    else draft.hangar.spacecraft.push(record);
  }, "hangar:save");
  bus.emit("hangar:saved", { record, overwritten: Boolean(existing) });
  return record;
}

export function deleteSpacecraft(id) {
  update((draft) => {
    draft.hangar.spacecraft = draft.hangar.spacecraft.filter((s) => s.id !== id);
  }, "hangar:delete");
}
