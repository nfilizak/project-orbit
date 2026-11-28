/**
 * engineering.js — Uzay aracı tasarım hesapları
 *
 * Bir tasarımdaki parçalara bakarak toplam kütle, kütle merkezi,
 * enerji dengesi ve maliyeti hesaplar. Aşama 7'de aerodinamik ve
 * yapısal dayanım göstergeleri eklenecek.
 *
 * Tasarım formatı (3D'ye hazır — her parçanın x, y, z konumu var):
 *   { parts: [ { componentId: "body-1u", position: { x: 0, y: 0, z: 0 } }, ... ] }
 * 2D ekranda z kullanılmaz ama saklanır; 3D sürümde aynı kayıt açılabilir.
 */

/** Katalogdan hızlı arama için id → parça haritası oluşturur. */
export function indexCatalog(components) {
  return new Map(components.map((component) => [component.id, component]));
}

/**
 * Tasarım özetini hesaplar.
 * @param {{parts: Array}} design
 * @param {Map<string, object>} catalogIndex  indexCatalog() çıktısı
 */
export function computeDesignSummary(design, catalogIndex) {
  let totalMassKg = 0;
  let totalCost = 0;
  let powerGenerationW = 0;
  let powerConsumptionW = 0;
  const weighted = { x: 0, y: 0, z: 0 };
  const missing = [];

  for (const part of design.parts) {
    const component = catalogIndex.get(part.componentId);
    if (!component) {
      missing.push(part.componentId);
      continue;
    }
    const { x = 0, y = 0, z = 0 } = part.position ?? {};
    totalMassKg += component.massKg;
    totalCost += component.cost;
    powerGenerationW += component.powerGenerationW ?? 0;
    powerConsumptionW += component.powerConsumptionW ?? 0;
    weighted.x += component.massKg * x;
    weighted.y += component.massKg * y;
    weighted.z += component.massKg * z;
  }

  // Kütle merkezi: Σ(m·konum) / Σm
  const centerOfMass =
    totalMassKg > 0
      ? { x: weighted.x / totalMassKg, y: weighted.y / totalMassKg, z: weighted.z / totalMassKg }
      : { x: 0, y: 0, z: 0 };

  return {
    totalMassKg,
    totalCost,
    centerOfMass,
    powerGenerationW,
    powerConsumptionW,
    powerBalanceW: powerGenerationW - powerConsumptionW, // pozitif = enerji fazlası
    missingComponents: missing,
  };
}
