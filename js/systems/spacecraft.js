/**
 * spacecraft.js — CubeSat tasarım hesapları ve kontrolleri
 *
 * Tasarım biçimi (kayıtlara ve 3D sürüme uygun, düz veri):
 *   {
 *     bodyId: "body-cubesat-1u",
 *     stack:  ["battery-liion-small", "obc-basic", ...],  // iç parçalar, ALTTAN ÜSTE
 *     faces:  ["solar-panel-body", ...],                    // gövde yüzleri (en fazla 4)
 *     wings:  ["solar-panel-deployable", ...],              // açılır kanatlar (en fazla 2)
 *     wrap:   ["thermal-mli"]                               // saran katman (en fazla 1)
 *   }
 *
 * İç yığın gövdenin en altından başlar ve parçalar üst üste dizilir.
 * Kütle merkezi yalnızca dikey eksende (y) değişir; yüzey panelleri ve
 * kanatlar simetrik takıldığı için merkezdedir.
 *
 * EĞİTİM MODELİ: gerçek CubeSat standartları daha ayrıntılıdır.
 * Kütle ve kütle merkezi sınırları görevlerde "görev kuralı" olarak verilir.
 */

import { indexCatalog, computeDesignSummary } from "./engineering.js";

export const MAX_FACES = 4;
export const MAX_WINGS = 2;
export const MAX_WRAP = 1;

export function createEmptyDesign(bodyId = "body-cubesat-1u") {
  return { bodyId, stack: [], faces: [], wings: [], wrap: [] };
}

/** Bir parçanın tasarımda hangi listeye girdiği */
export function listForMount(mount) {
  return { internal: "stack", face: "faces", wing: "wings", wrap: "wrap" }[mount] ?? null;
}

export function mountLimit(mount) {
  return { face: MAX_FACES, wing: MAX_WINGS, wrap: MAX_WRAP }[mount] ?? Infinity;
}

/**
 * Tasarımı yerleşime çevirir: her parçanın konumu (cm), yığın yüksekliği vb.
 * @returns {{ body, height, stackHeight, placed: Array<{ component, list, index, y0?, y1?, position }>, missing: string[] }}
 */
export function computeLayout(design, catalogIndex) {
  const body = catalogIndex.get(design.bodyId) ?? null;
  const height = body?.internalHeightCm ?? 0;
  const center = height / 2;
  const placed = [];
  const missing = [];

  let y = 0;
  design.stack.forEach((id, index) => {
    const component = catalogIndex.get(id);
    if (!component) return missing.push(id);
    const h = component.heightCm ?? 1;
    placed.push({ component, list: "stack", index, y0: y, y1: y + h, position: { x: 0, y: y + h / 2, z: 0 } });
    y += h;
  });
  for (const list of ["faces", "wings", "wrap"]) {
    (design[list] ?? []).forEach((id, index) => {
      const component = catalogIndex.get(id);
      if (!component) return missing.push(id);
      placed.push({ component, list, index, position: { x: 0, y: center, z: 0 } });
    });
  }
  return { body, height, stackHeight: y, placed, missing };
}

/**
 * Tasarım özeti: kütle, kütle merkezi, hacim, enerji, maliyet.
 */
export function summarizeDesign(design, catalog) {
  const catalogIndex = catalog instanceof Map ? catalog : indexCatalog(catalog);
  const layout = computeLayout(design, catalogIndex);
  const parts = [];
  if (layout.body) parts.push({ componentId: layout.body.id, position: { x: 0, y: layout.height / 2, z: 0 } });
  for (const p of layout.placed) parts.push({ componentId: p.component.id, position: p.position });
  const summary = computeDesignSummary({ parts }, catalogIndex);
  const comOffsetCm = layout.body ? summary.centerOfMass.y - layout.height / 2 : 0;
  const batteryWh = layout.placed.reduce((sum, p) => sum + (p.component.capacityWh ?? 0), 0);
  const categories = {};
  for (const p of layout.placed) categories[p.component.category] = (categories[p.component.category] ?? 0) + 1;

  return {
    layout,
    totalMassKg: summary.totalMassKg,
    totalCost: summary.totalCost,
    comYcm: summary.centerOfMass.y,
    comOffsetCm,
    stackHeightCm: layout.stackHeight,
    internalHeightCm: layout.height,
    volumeRatio: layout.height ? layout.stackHeight / layout.height : 0,
    powerGenerationW: summary.powerGenerationW,
    powerConsumptionW: summary.powerConsumptionW,
    powerBalanceW: summary.powerBalanceW,
    batteryWh,
    categories,
    unitsU: layout.body?.unitsU ?? 0,
  };
}

/**
 * Tasarımı görev kurallarına göre kontrol eder.
 * constraints: {
 *   maxMassKg, maxComOffsetCm, budget,
 *   required: [{ category, min, label }],
 *   requirePowerBalance: boolean
 * }
 * @returns {Array<{ id, label, ok, detail, hard }>}  hard: geçmesi zorunlu kontrol
 */
export function checkDesign(summary, constraints = {}) {
  const fmt = (n, d = 2) => n.toFixed(d).replace(".", ",");
  const checks = [];
  checks.push({
    id: "body", hard: true, label: "Gövde seçildi",
    ok: Boolean(summary.layout.body),
    detail: summary.layout.body ? summary.layout.body.name : "Önce bir gövde seç",
  });
  checks.push({
    id: "fit", hard: true, label: "Parçalar gövdeye sığıyor",
    ok: summary.stackHeightCm <= summary.internalHeightCm + 1e-9,
    detail: `${fmt(summary.stackHeightCm, 1)} / ${fmt(summary.internalHeightCm, 0)} cm iç yükseklik`,
  });
  if (constraints.maxMassKg) {
    checks.push({
      id: "mass", hard: true, label: `Kütle ≤ ${fmt(constraints.maxMassKg)} kg`,
      ok: summary.totalMassKg <= constraints.maxMassKg + 1e-9,
      detail: `${fmt(summary.totalMassKg, 3)} kg`,
    });
  }
  if (constraints.maxComOffsetCm) {
    checks.push({
      id: "com", hard: true, label: `Kütle merkezi sapması ≤ ${fmt(constraints.maxComOffsetCm, 1)} cm`,
      ok: Math.abs(summary.comOffsetCm) <= constraints.maxComOffsetCm + 1e-9,
      detail: `${summary.comOffsetCm >= 0 ? "+" : "−"}${fmt(Math.abs(summary.comOffsetCm))} cm (${summary.comOffsetCm >= 0 ? "yukarıda" : "aşağıda"})`,
    });
  }
  if (constraints.budget) {
    checks.push({
      id: "budget", hard: true, label: `Maliyet ≤ ${constraints.budget} kredi`,
      ok: summary.totalCost <= constraints.budget,
      detail: `${summary.totalCost} kredi`,
    });
  }
  for (const req of constraints.required ?? []) {
    const count = summary.categories[req.category] ?? 0;
    checks.push({
      id: `req-${req.category}`, hard: true, label: req.label,
      ok: count >= (req.min ?? 1),
      detail: `${count} adet`,
    });
  }
  if (constraints.requirePowerBalance) {
    checks.push({
      id: "power", hard: true, label: "Güneşte enerji üretimi ≥ tüketim",
      ok: summary.powerBalanceW >= 0,
      detail: `${fmt(summary.powerGenerationW, 1)} W üretim / ${fmt(summary.powerConsumptionW, 1)} W tüketim`,
    });
  }
  return checks;
}

/**
 * Onaylanan bir tasarımın kriter puanları (0–100).
 * failedSubmissions: kuralları sağlamadan teste gönderme sayısı.
 */
export function scoreDesign(summary, constraints, failedSubmissions = 0, hintUsed = false) {
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const checks = checkDesign(summary, constraints);
  const reqChecks = checks.filter((c) => c.id.startsWith("req-"));

  const technical = clamp(100 - failedSubmissions * 15 - (hintUsed ? 15 : 0));
  const requirements = reqChecks.length ? clamp((reqChecks.filter((c) => c.ok).length / reqChecks.length) * 100) : 100;

  // Tasarım kalitesi: kütle merkezi merkeze ne kadar yakın?
  const tol = constraints.maxComOffsetCm ?? 2;
  const comRatio = Math.min(1, Math.abs(summary.comOffsetCm) / tol);
  const design = clamp(100 - comRatio * 40);

  // Maliyet: bütçenin %85'i ve altı → 100; bütçede → 70; bütçe üstü → 0
  let cost = 100;
  if (constraints.budget) {
    const ratio = summary.totalCost / constraints.budget;
    cost = ratio > 1 ? 0 : ratio <= 0.85 ? 100 : clamp(100 - ((ratio - 0.85) / 0.15) * 30);
  }

  const energy = constraints.requirePowerBalance ? (summary.powerBalanceW >= 0 ? 100 : 0) : 100;
  return { technical, requirements, design, cost, energy };
}
