/**
 * storage.js — Yerel kayıt sistemi
 *
 * Oyuncu ilerlemesini tarayıcının localStorage alanına kaydeder.
 * Sunucu veya hesap gerekmez; kayıt oyuncunun kendi tarayıcısında durur.
 * (GitHub Pages'te de aynen çalışır.)
 *
 * localStorage kullanılamıyorsa (gizli sekme, kısıtlı tarayıcı) oyun
 * çökmez: kayıt geçici olarak bellekte tutulur ve uyarı verilir.
 */

const memoryFallback = new Map();
let usingFallback = false;

function storageAvailable() {
  try {
    const testKey = "__orbit_test__";
    window.localStorage.setItem(testKey, "1");
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

if (!storageAvailable()) {
  usingFallback = true;
  console.warn("[storage] localStorage kullanılamıyor; ilerleme sadece bu oturumda tutulacak.");
}

export function isPersistent() {
  return !usingFallback;
}

export function saveJSON(key, value) {
  const text = JSON.stringify(value);
  if (usingFallback) {
    memoryFallback.set(key, text);
    return true;
  }
  try {
    window.localStorage.setItem(key, text);
    return true;
  } catch (error) {
    console.error("[storage] Kayıt yazılamadı:", error);
    return false;
  }
}

export function loadJSON(key) {
  try {
    const text = usingFallback ? memoryFallback.get(key) : window.localStorage.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch (error) {
    console.error("[storage] Kayıt okunamadı (bozuk olabilir):", error);
    return null;
  }
}

export function removeKey(key) {
  if (usingFallback) {
    memoryFallback.delete(key);
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* sessizce geç */
  }
}
