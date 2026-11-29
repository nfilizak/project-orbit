/**
 * game-state.js — Oyun durumu
 *
 * Oyunun "tek doğru kaynağı": oyuncu profili, seviye, görev ilerlemesi,
 * hangardaki araçlar, açılmış teknolojiler ve ayarlar burada tutulur.
 *
 * Kurallar:
 *  - Arayüz durumu doğrudan değiştirmez; update() fonksiyonunu kullanır.
 *  - Her değişiklikten sonra "state:changed" olayı yayınlanır ve kayıt yapılır.
 *  - Kayıt formatının bir sürüm numarası (SCHEMA_VERSION) vardır. İleride
 *    format değişirse eski kayıtlar migrate() ile yeni formata çevrilir;
 *    böylece oyuncuların ilerlemesi kaybolmaz.
 */

import { bus } from "./event-bus.js";
import { saveJSON, loadJSON, removeKey } from "./storage.js";

const SAVE_KEY = "project-orbit-save";
export const SCHEMA_VERSION = 1;

/** Yeni bir oyuncu için başlangıç durumu. */
export function createDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    player: {
      name: "",
      level: 1,
      xp: 0,
      credits: 1000, // oyun içi bütçe (maliyet yönetimi için)
      specialization: null, // ilk görevde seçilen uzmanlık alanı
    },
    missions: {
      currentId: "m01",
      completed: {}, // { "m01": { score: 87, completedAt: "..." } }
      inProgress: null, // yarıda kalan görev: { missionId, stageId, results, startedAt }
      lastReport: null, // son tamamlanan görevin raporu (sonuç ekranı için)
    },
    research: {
      unlocked: ["tech-basic-electronics"],
    },
    hangar: {
      spacecraft: [], // kayıtlı tasarımlar (Aşama 7+)
    },
    achievements: {
      unlocked: {}, // { "ach-first-steps": "2026-11-29T10:00:00Z" }
    },
    settings: {
      mode: "campaign", // "campaign" | "sandbox"
      sound: true,
    },
  };
}

/** Eski sürüm kayıtları güncel formata çevirir. */
function migrate(saved) {
  if (!saved || typeof saved !== "object") return null;
  // Şu an tek sürüm var. Örnek: if (saved.schemaVersion === 1) { ...; saved.schemaVersion = 2; }
  if (saved.schemaVersion !== SCHEMA_VERSION) {
    console.warn("[game-state] Tanınmayan kayıt sürümü, yeni oyun başlatılıyor.");
    return null;
  }
  // Eksik alanları varsayılanlarla tamamla (yeni alan eklendiğinde işe yarar).
  return deepMerge(createDefaultState(), saved);
}

function deepMerge(base, override) {
  const result = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const isPlainObject = value && typeof value === "object" && !Array.isArray(value);
    result[key] = isPlainObject && base[key] ? deepMerge(base[key], value) : value;
  }
  return result;
}

let state = createDefaultState();

/** Kayıtlı oyunu yükler; yoksa yeni durum oluşturur. */
export function initState() {
  const loaded = migrate(loadJSON(SAVE_KEY));
  state = loaded ?? createDefaultState();
  bus.emit("state:loaded", getState());
  return getState();
}

/** Durumun salt-okunur bir kopyasını verir (dışarıdan yanlışlıkla değiştirilemesin). */
export function getState() {
  return structuredClone(state);
}

/**
 * Durumu değiştirmenin tek yolu.
 * @param {(draft: object) => void} mutator  taslak üzerinde değişiklik yapan fonksiyon
 * @param {string} reason  değişikliğin nedeni (hata ayıklama için)
 */
export function update(mutator, reason = "update") {
  const draft = structuredClone(state);
  mutator(draft);
  state = draft;
  saveJSON(SAVE_KEY, state);
  bus.emit("state:changed", { reason, state: getState() });
}

/** Tüm ilerlemeyi siler ve yeni oyun başlatır. */
export function resetState() {
  removeKey(SAVE_KEY);
  state = createDefaultState();
  saveJSON(SAVE_KEY, state);
  bus.emit("state:changed", { reason: "reset", state: getState() });
}
