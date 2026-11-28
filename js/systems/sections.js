/**
 * sections.js — Araştırma merkezi bölümlerinin kilit mantığı
 *
 * Altı ana bölüm (Görevler, Laboratuvarlar, Mühendislik, Araştırma,
 * Hangar, Keşif) data/sections.json dosyasında tanımlıdır. Bir bölüm,
 * "unlockAfter" alanındaki görev tamamlanınca açılır. Böylece oyuncu
 * oyunu adım adım keşfeder (kademeli zorluk).
 *
 * Serbest modda (sandbox) tüm bölümler baştan açıktır.
 */

export function isSectionUnlocked(section, completedMap, mode = "campaign") {
  if (mode === "sandbox") return true;
  return !section.unlockAfter || Boolean(completedMap[section.unlockAfter]);
}

export function getSectionById(sections, sectionId) {
  return sections.find((section) => section.id === sectionId) ?? null;
}
