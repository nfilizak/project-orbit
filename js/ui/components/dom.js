/**
 * dom.js — Arayüz yardımcı fonksiyonları
 *
 * Ekran dosyalarında tekrar eden küçük işler burada toplanır.
 */

/**
 * Kullanıcıdan gelen metni HTML'e güvenle yerleştirmek için özel
 * karakterleri dönüştürür. Örneğin oyuncu adına "<b>" yazılırsa
 * sayfa bozulmaz, metin olduğu gibi görünür.
 */
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const numberFormatter = new Intl.NumberFormat("tr-TR");

/** Sayıyı Türkçe biçimde yazar: 12500 → "12.500" */
export function formatNumber(value) {
  return numberFormatter.format(value);
}

const dateFormatter = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const timeFormatter = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });

/** Oyun evreninin tarihi: bugünün gün ve ayı, yıl 2042. */
export function formatStoryDate(now = new Date()) {
  const storyDate = new Date(now);
  storyDate.setFullYear(2042);
  return dateFormatter.format(storyDate);
}

/** UTC saat (görev kontrol merkezlerinde ortak saat UTC'dir). */
export function formatUtcTime(now = new Date()) {
  return `${timeFormatter.format(now)} UTC`;
}

const shortDateFormatter = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" });

/** ISO tarih metnini kısa Türkçe tarihe çevirir: "29 Kas 2026" */
export function formatShortDate(isoText) {
  if (!isoText) return "—";
  const date = new Date(isoText);
  return Number.isNaN(date.getTime()) ? "—" : shortDateFormatter.format(date);
}

/** 0–1 arası oranı yüzdeye çevirir: 0.42 → "%42" */
export function formatPercent(ratio) {
  return `%${Math.round(ratio * 100)}`;
}
