/**
 * center.js — Araştırma merkezi haritasının mantığı
 *
 * Harita verisini (data/center-map.json), bölümleri ve oyuncu durumunu
 * birleştirerek çizime hazır bir "harita modeli" üretir. Çizim yapmaz.
 *
 * Bu ayrım 3D için önemli: ileride Three.js ile çizilecek 3D kampüs de
 * aynı modeli kullanabilir; sadece çizim kodu değişir.
 */

import { getActiveMission, getMissionById } from "./missions.js";
import { isSectionUnlocked, getSectionById } from "./sections.js";

/** Aktif görevin yapıldığı bölüm (ör. "İlk Devre" → laboratuvarlar). */
export function getActiveSectionId(activeMission, labToSection) {
  if (!activeMission) return null;
  return labToSection[activeMission.lab] ?? "missions";
}

/**
 * @returns {{ viewBox, buildings: Array, decorations: Array, activeMission, activeSectionId }}
 */
export function buildCenterModel(data, state) {
  const { centerMap, sections, missions } = data;
  const completed = state.missions.completed;
  const activeMission = getActiveMission(missions.missions, completed);
  const activeSectionId = getActiveSectionId(activeMission, centerMap.labToSection);

  const buildings = centerMap.buildings.map((building) => {
    const section = getSectionById(sections.sections, building.sectionId);
    const unlocked = section ? isSectionUnlocked(section, completed, state.settings.mode) : false;
    const requirement = section?.unlockAfter ? getMissionById(missions.missions, section.unlockAfter) : null;
    return {
      ...building,
      section,
      unlocked,
      requirementTitle: requirement?.title ?? null,
      isActive: building.sectionId === activeSectionId,
      center: { x: building.x + building.w / 2, y: building.y + building.h / 2 },
    };
  });

  return {
    viewBox: centerMap.viewBox,
    buildings,
    decorations: centerMap.decorations,
    activeMission,
    activeSectionId,
  };
}
