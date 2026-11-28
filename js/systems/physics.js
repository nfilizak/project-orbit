/**
 * physics.js — Eğitim amaçlı basitleştirilmiş fizik formülleri
 *
 * ÖNEMLİ: Buradaki modeller lise seviyesinde, öğretmek için
 * sadeleştirilmiştir. Gerçek mühendislik hesaplarının yerine geçmez.
 * Her fonksiyon tek bir formül uygular ve birimleri açıkça yazılıdır.
 *
 * Saf fonksiyonlar: aynı girdi → her zaman aynı çıktı. Ekrana dokunmaz.
 * Bu yüzden ileride 2D, 3D veya Unity sürümü aynı formülleri kullanabilir.
 */

export const CONSTANTS = Object.freeze({
  g0: 9.80665,               // Dünya yüzeyinde yerçekimi ivmesi (m/s²)
  G: 6.674e-11,              // Evrensel çekim sabiti (N·m²/kg²)
  EARTH_MASS: 5.972e24,      // Dünya kütlesi (kg)
  EARTH_RADIUS: 6.371e6,     // Dünya ortalama yarıçapı (m)
  SEA_LEVEL_AIR_DENSITY: 1.225, // Deniz seviyesinde hava yoğunluğu (kg/m³)
  STEFAN_BOLTZMANN: 5.670e-8,   // (W/m²·K⁴)
});

// ---------- Elektrik ----------

/** Ohm kanunu: I = V / R  → akım (A) */
export function current(voltageV, resistanceOhm) {
  if (resistanceOhm <= 0) throw new RangeError("Direnç sıfırdan büyük olmalı.");
  return voltageV / resistanceOhm;
}

/** Elektriksel güç: P = V × I  → güç (W) */
export function electricalPower(voltageV, currentA) {
  return voltageV * currentA;
}

/** Seri bağlı dirençler: R = R1 + R2 + ...  (Ω) */
export function seriesResistance(resistances) {
  return resistances.reduce((sum, r) => sum + r, 0);
}

/** Paralel bağlı dirençler: 1/R = 1/R1 + 1/R2 + ...  (Ω) */
export function parallelResistance(resistances) {
  if (resistances.some((r) => r <= 0)) throw new RangeError("Her direnç sıfırdan büyük olmalı.");
  return 1 / resistances.reduce((sum, r) => sum + 1 / r, 0);
}

/** Enerji: E = P × t  → watt-saat (Wh) */
export function energyWh(powerW, hours) {
  return powerW * hours;
}

// ---------- Mekanik ----------

/** Newton'un 2. yasası: a = F / m  → ivme (m/s²) */
export function acceleration(forceN, massKg) {
  return forceN / massKg;
}

/** Momentum: p = m × v  (kg·m/s) */
export function momentum(massKg, velocityMs) {
  return massKg * velocityMs;
}

/** Aerodinamik sürükleme: F = ½ × ρ × v² × Cd × A  → kuvvet (N) */
export function dragForce(airDensity, velocityMs, dragCoefficient, areaM2) {
  return 0.5 * airDensity * velocityMs ** 2 * dragCoefficient * areaM2;
}

// ---------- Roket ve yörünge ----------

/**
 * Tsiolkovsky roket denklemi: Δv = Isp × g0 × ln(m0 / mf)
 * @param ispS  özgül itki (saniye)
 * @param wetMassKg  yakıtlı kütle
 * @param dryMassKg  yakıtsız kütle
 * @returns hız değişimi (m/s)
 */
export function rocketDeltaV(ispS, wetMassKg, dryMassKg) {
  if (dryMassKg <= 0 || wetMassKg < dryMassKg) throw new RangeError("Kütleler geçersiz.");
  return ispS * CONSTANTS.g0 * Math.log(wetMassKg / dryMassKg);
}

/** Dairesel yörünge hızı: v = √(G·M / r)  → (m/s). Rakım km cinsinden. */
export function circularOrbitVelocity(altitudeKm) {
  const r = CONSTANTS.EARTH_RADIUS + altitudeKm * 1000;
  return Math.sqrt((CONSTANTS.G * CONSTANTS.EARTH_MASS) / r);
}

/** Yörünge periyodu: T = 2πr / v  → (dakika). Rakım km cinsinden. */
export function orbitalPeriodMinutes(altitudeKm) {
  const r = CONSTANTS.EARTH_RADIUS + altitudeKm * 1000;
  return (2 * Math.PI * r) / circularOrbitVelocity(altitudeKm) / 60;
}

// ---------- Isı ----------

/** Isı enerjisi: Q = m × c × ΔT  → (J) */
export function heatEnergy(massKg, specificHeat, deltaTempK) {
  return massKg * specificHeat * deltaTempK;
}

/** Işınımla ısı kaybı (Stefan–Boltzmann): P = ε × σ × A × T⁴  → (W) */
export function radiatedPower(emissivity, areaM2, tempK) {
  return emissivity * CONSTANTS.STEFAN_BOLTZMANN * areaM2 * tempK ** 4;
}
