/**
 * missions.js — Görev sistemi
 *
 * Görevlerin aşamalarını, kilit durumlarını ve puanlamasını yönetir.
 * Görev içerikleri data/missions.json dosyasındadır. Aşama 5'te
 * görev akışı (aşamalar arası geçiş) eklenecek.
 *
 * Tek doğru çözüm yok: puanlama, oyuncunun tasarımını belirli
 * kriterlere göre değerlendirir; farklı tasarımlar da yüksek puan alabilir.
 */

/** Her görevin geçtiği aşamalar (sıra önemli). */
export const MISSION_STAGES = Object.freeze([
  { id: "briefing",     title: "Görev Brifingi" },
  { id: "engineering",  title: "Mühendislik" },
  { id: "simulation",   title: "Simülasyon" },
  { id: "diagnostics",  title: "Arıza Tespiti" },
  { id: "optimization", title: "Optimizasyon" },
  { id: "complete",     title: "Görev Tamamlandı" },
]);

/** Değerlendirme kriterleri ve varsayılan ağırlıkları (toplam = 1). */
export const SCORE_CRITERIA = Object.freeze([
  { id: "technical",    title: "Teknik başarı",        weight: 0.30 },
  { id: "energy",       title: "Enerji verimliliği",   weight: 0.20 },
  { id: "cost",         title: "Maliyet yönetimi",     weight: 0.15 },
  { id: "design",       title: "Tasarım kalitesi",     weight: 0.15 },
  { id: "requirements", title: "Görev gereksinimleri", weight: 0.20 },
]);

export function getMissionById(missions, missionId) {
  return missions.find((mission) => mission.id === missionId) ?? null;
}

/** Görev açık mı? Önkoşul görevlerin hepsi tamamlandıysa açıktır. */
export function isMissionUnlocked(mission, completedMap) {
  return (mission.prerequisites ?? []).every((id) => Boolean(completedMap[id]));
}

/**
 * Kriter puanlarından (0–100) ağırlıklı toplam puan hesaplar.
 * Görev, missions.json içinde kendi ağırlıklarını verebilir.
 * @param {Record<string, number>} criterionScores  ör. { technical: 90, energy: 70, ... }
 * @param {Record<string, number>} [customWeights]
 */
export function computeMissionScore(criterionScores, customWeights = {}) {
  let total = 0;
  let weightSum = 0;
  for (const criterion of SCORE_CRITERIA) {
    const weight = customWeights[criterion.id] ?? criterion.weight;
    const score = Math.min(100, Math.max(0, criterionScores[criterion.id] ?? 0));
    total += score * weight;
    weightSum += weight;
  }
  return weightSum > 0 ? Math.round(total / weightSum) : 0;
}

/** Görevleri kampanya sırasına göre sıralar (orijinal diziyi değiştirmez). */
export function sortMissions(missions) {
  return [...missions].sort((a, b) => a.order - b.order);
}

/**
 * Bir görevin oyuncu açısından durumu:
 *  "completed" tamamlandı · "active" sıradaki görev · "available" açık · "locked" kilitli
 */
export function getMissionStatus(mission, completedMap, activeMissionId) {
  if (completedMap[mission.id]) return "completed";
  if (mission.id === activeMissionId) return "active";
  return isMissionUnlocked(mission, completedMap) ? "available" : "locked";
}

/** Sıradaki görev: sırası en küçük, tamamlanmamış ve açık olan görev. Hepsi bittiyse null. */
export function getActiveMission(missions, completedMap) {
  return (
    sortMissions(missions).find(
      (mission) => !completedMap[mission.id] && isMissionUnlocked(mission, completedMap)
    ) ?? null
  );
}

/** Kampanya ilerlemesi: { completed, total, ratio } */
export function getCampaignProgress(missions, completedMap) {
  const completed = missions.filter((mission) => completedMap[mission.id]).length;
  return { completed, total: missions.length, ratio: missions.length ? completed / missions.length : 0 };
}

/** Puanı yıldız derecesine çevirir (1–3). */
export function starsForScore(score) {
  if (score >= 85) return 3;
  if (score >= 65) return 2;
  if (score >= 40) return 1;
  return 0;
}
