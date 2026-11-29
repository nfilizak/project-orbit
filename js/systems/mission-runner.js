/**
 * mission-runner.js — Görev akışı ve puan hesabı
 *
 * Bir görevin içerik dosyası (data/missions/m01.json gibi) aşamalara
 * bölünmüştür. Her aşamada bir veya daha fazla alıştırma vardır.
 * Bu modül:
 *   - hangi aşamaların oynanacağını,
 *   - bir aşamanın bitip bitmediğini,
 *   - alıştırma puanlarından 5 kriterli görev puanını
 * hesaplar. Ekrana çizmez, durumu değiştirmez.
 *
 * Alıştırma sonuçlarının biçimi: { "process-order": { score: 80, graded: true }, ... }
 * Bazı alıştırmalar (ör. uzay aracı tasarımı) birden çok kritere puan verir:
 *   { "cubesat-design": { score: 85, criteria: { technical: 100, cost: 90, ... } } }
 * Bu durumda puan kaynağı "cubesat-design.cost" biçiminde yazılır.
 */

import { MISSION_STAGES, SCORE_CRITERIA, computeMissionScore, starsForScore } from "./missions.js";

/** Oyuncunun alıştırma çözdüğü aşamalar (brifing ve tamamlandı hariç). */
export const PLAY_STAGE_IDS = MISSION_STAGES.map((s) => s.id).filter((id) => id !== "briefing" && id !== "complete");

/** İçerikte tanımlı oynanabilir aşamalar, doğru sırayla. */
export function getPlayableStages(content) {
  return PLAY_STAGE_IDS.filter((id) => content.stages?.[id]?.tasks?.length);
}

export function getStageTasks(content, stageId) {
  return content.stages?.[stageId]?.tasks ?? [];
}

export function isStageComplete(content, stageId, results) {
  return getStageTasks(content, stageId).every((task) => results[task.id]);
}

/** Bir aşamadan sonraki aşama. Son oynanabilir aşamadan sonra "complete". */
export function nextStageId(content, stageId) {
  const stages = getPlayableStages(content);
  const index = stages.indexOf(stageId);
  return index >= 0 && index < stages.length - 1 ? stages[index + 1] : "complete";
}

/** Tüm puanlı alıştırmalar */
export function getGradedTasks(content) {
  return getPlayableStages(content).flatMap((id) => getStageTasks(content, id)).filter((t) => t.graded !== false);
}

/** "görev" veya "görev.kriter" biçimindeki kaynağın puanı */
function resultScore(results, ref) {
  const [taskId, criterion] = ref.split(".");
  const result = results[taskId];
  if (!result) return undefined;
  return criterion ? result.criteria?.[criterion] : result.score;
}

/**
 * Görev raporu: kriter puanları, ağırlıklar, toplam puan ve yıldız.
 * Her kriterin puanı, ona bağlı alıştırmaların ortalamasıdır.
 */
export function computeReport(content, results) {
  const sources = content.scoring?.sources ?? {};
  const weights = content.scoring?.weights ?? {};
  const criteria = SCORE_CRITERIA.map((criterion) => {
    const taskIds = sources[criterion.id] ?? [];
    const scores = taskIds.map((ref) => resultScore(results, ref)).filter((s) => typeof s === "number");
    const weight = weights[criterion.id] ?? criterion.weight;
    return {
      id: criterion.id,
      title: criterion.title,
      weight,
      score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      applicable: weight > 0 && taskIds.length > 0,
    };
  });
  // Rapor her zaman %100'e tamamlanmış ağırlıkları göstersin
  const weightSum = criteria.filter((c) => c.applicable).reduce((sum, c) => sum + c.weight, 0);
  if (weightSum > 0) for (const c of criteria) if (c.applicable) c.weight = c.weight / weightSum;
  const criterionScores = Object.fromEntries(criteria.map((c) => [c.id, c.score]));
  const customWeights = Object.fromEntries(criteria.map((c) => [c.id, c.applicable ? c.weight : 0]));
  const total = computeMissionScore(criterionScores, customWeights);
  return { criteria: criteria.filter((c) => c.applicable), total, stars: starsForScore(total) };
}

/** İçerik dosyası geçerli mi? Sorun listesi döner (sistem kontrolü için). */
export function validateMissionContent(content, validateTask) {
  const problems = [];
  const stages = getPlayableStages(content);
  if (stages.length === 0) problems.push("oynanabilir aşama yok");
  const allIds = new Set();
  for (const stageId of stages) {
    for (const task of getStageTasks(content, stageId)) {
      if (allIds.has(task.id)) problems.push(`tekrarlanan alıştırma: ${task.id}`);
      allIds.add(task.id);
      for (const p of validateTask(task)) problems.push(`${task.id}: ${p}`);
    }
  }
  const weights = Object.values(content.scoring?.weights ?? {});
  const sum = weights.reduce((a, b) => a + b, 0);
  if (weights.length && Math.abs(sum - 1) > 0.001) problems.push(`kriter ağırlıklarının toplamı 1 değil (${sum.toFixed(2)})`);
  for (const [criterion, ids] of Object.entries(content.scoring?.sources ?? {})) {
    for (const ref of ids) if (!allIds.has(ref.split(".")[0])) problems.push(`${criterion} kaynağı bulunamadı: ${ref}`);
  }
  return problems;
}
