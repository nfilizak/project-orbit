/**
 * circuit.js — Basit doğru akım devresi çözücü (elektronik laboratuvarı)
 *
 * Devre modeli: bir pil ve ona SERİ bağlı elemanlar. Elemanlardan biri
 * "paralel direnç çifti" olabilir; böylece seri ve paralel bağlantı
 * birlikte öğretilir.
 *
 * Eleman türleri:
 *   { type: "resistor", ohms: 470 }
 *   { type: "led", color: "red" }           → sabit ileri gerilim düşümü (Vf)
 *   { type: "switch", closed: true }
 *   { type: "parallel", ohms: [100, 220] }  → iki direnç paralel
 *
 * EĞİTİM MODELİ: LED'i sabit gerilim düşümü olarak modelliyoruz (gerçekte
 * akıma bağlı olarak biraz değişir). Pilin iç direnci yok sayılıyor; kısa
 * devrede bunun yerine çok küçük bir "kablo direnci" kullanılıyor.
 *
 * Saf fonksiyonlar; ekrana dokunmaz.
 */

import { parallelResistance } from "./physics.js";

/** LED türleri: ileri gerilim (V) ve en yüksek güvenli akım (A). Eğitim amaçlı tipik değerler. */
export const LED_TYPES = Object.freeze({
  red: { name: "Kırmızı LED", forwardVoltage: 2.0, maxCurrent: 0.02, color: "#ff4d4d" },
  green: { name: "Yeşil LED", forwardVoltage: 2.2, maxCurrent: 0.02, color: "#3fd17a" },
  blue: { name: "Mavi LED", forwardVoltage: 3.0, maxCurrent: 0.02, color: "#4d8bff" },
});

/** Laboratuvarda seçilebilen standart direnç değerleri (Ω) */
export const RESISTOR_VALUES = Object.freeze([10, 22, 47, 68, 100, 150, 220, 330, 470, 680, 1000, 2200, 4700, 10000]);

/** Laboratuvardaki piller (V) */
export const BATTERY_VOLTAGES = Object.freeze([1.5, 3, 4.5, 5, 9]);

export const RESISTOR_POWER_RATING = 0.25; // W — küçük dirençlerin tipik dayanımı
const WIRE_RESISTANCE = 0.1; // Ω — kısa devre hesabı için
const SHORT_CIRCUIT_CURRENT = 1; // A — bunun üstü "kısa devre" sayılır
const LED_BURN_FACTOR = 1.5; // max akımın 1,5 katı → LED yanar

/** Direnç değerini okunur yazar: 470 → "470 Ω", 2200 → "2,2 kΩ" */
export function formatOhms(ohms) {
  if (ohms >= 1000) {
    const k = ohms / 1000;
    return `${String(Number.isInteger(k) ? k : k.toFixed(1)).replace(".", ",")} kΩ`;
  }
  return `${ohms} Ω`;
}

/** Bir elemanın eşdeğer direnci (LED ve anahtar için 0) */
function elementResistance(element) {
  if (element.type === "resistor") return element.ohms;
  if (element.type === "parallel") return parallelResistance(element.ohms);
  return 0;
}

/**
 * LED parlaklık durumu:
 *   off (akım yok) · dim (sönük) · normal · bright (sınırda, fazla) · burnt (yandı)
 */
export function ledState(current, led) {
  if (current <= 0.0005) return "off";
  if (current < 0.005) return "dim";
  if (current <= led.maxCurrent) return "normal";
  if (current <= led.maxCurrent * LED_BURN_FACTOR) return "bright";
  return "burnt";
}

/**
 * Devreyi çözer.
 * @param {{ voltage: number, elements: Array }} circuit
 * @returns {{
 *   status: "open" | "ok" | "short" | "no-flow",
 *   current: number,                 // A
 *   totalResistance: number,         // Ω (LED hariç)
 *   ledVoltage: number,              // toplam LED gerilim düşümü (V)
 *   elements: Array<{ voltage, current, power, state?, warning? }>,
 *   warnings: string[]
 * }}
 */
export function solveCircuit({ voltage, elements }) {
  const warnings = [];
  const open = elements.some((e) => e.type === "switch" && !e.closed);
  const leds = elements.filter((e) => e.type === "led").map((e) => LED_TYPES[e.color] ?? LED_TYPES.red);
  const ledVoltage = leds.reduce((sum, led) => sum + led.forwardVoltage, 0);
  const resistance = elements.reduce((sum, e) => sum + elementResistance(e), 0);

  let status = "ok";
  let current = 0;

  if (open) {
    status = "open";
  } else if (voltage <= ledVoltage) {
    // Pil gerilimi LED'lerin ileri gerilimini aşamıyor → akım akmaz
    status = "no-flow";
  } else {
    current = (voltage - ledVoltage) / Math.max(resistance, WIRE_RESISTANCE);
    if (current > SHORT_CIRCUIT_CURRENT) status = "short";
  }

  // Açık devrede bütün gerilim açık anahtarın uçlarında görülür.
  const results = elements.map((element) => {
    if (element.type === "switch") {
      const v = !element.closed && status === "open" ? voltage : 0;
      return { voltage: v, current, power: 0 };
    }
    if (element.type === "led") {
      const led = LED_TYPES[element.color] ?? LED_TYPES.red;
      const state = ledState(current, led);
      const v = current > 0 ? led.forwardVoltage : 0;
      const result = { voltage: v, current, power: v * current, state };
      if (state === "bright") result.warning = "LED sınırın üstünde çalışıyor, ömrü kısalır.";
      if (state === "burnt") result.warning = "LED aşırı akımdan yandı!";
      return result;
    }
    const r = elementResistance(element);
    const v = current * r;
    const result = { voltage: v, current, power: current * current * r };
    if (element.type === "parallel") {
      result.branchCurrents = element.ohms.map((ohms) => v / ohms);
    }
    if (result.power > RESISTOR_POWER_RATING) result.warning = "Direnç dayanabileceğinden fazla güç harcıyor, ısınıyor!";
    return result;
  });

  if (status === "short") warnings.push("Kısa devre! Akımı sınırlayan direnç yok, pil hızla ısınır ve boşalır.");
  if (status === "no-flow" && leds.length) warnings.push("Pil gerilimi LED'leri yakmaya yetmiyor.");
  for (const r of results) if (r.warning && !warnings.includes(r.warning)) warnings.push(r.warning);

  return { status, current, totalResistance: resistance, ledVoltage, elements: results, warnings };
}

/** Bir LED'i istenen akımda çalıştırmak için gereken direnç: R = (V − Vf) / I */
export function requiredResistor(voltage, ledColor, targetCurrent) {
  const led = LED_TYPES[ledColor] ?? LED_TYPES.red;
  return (voltage - led.forwardVoltage) / targetCurrent;
}
