/**
 * identity.js — Araştırmacı kimliği yardımcıları
 *
 * Kontrol paneli ve profil ekranı aynı kimlik bilgilerini gösterir;
 * tekrar yazmamak için burada toplandı.
 */

/** "Ayşe Yılmaz" → "AY" */
export function initials(name) {
  return (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toLocaleUpperCase("tr-TR"))
    .join("");
}

/** Kariyere özel, değişmeyen kimlik numarası (ad + başlangıç zamanından türetilir). */
export function researcherId(state) {
  let hash = 0;
  for (const char of `${state.createdAt}`) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return `ORB-42-${String(hash % 10000).padStart(4, "0")}`;
}
