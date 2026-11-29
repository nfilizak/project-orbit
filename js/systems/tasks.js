/**
 * tasks.js — Görev içi alıştırmaların değerlendirilmesi
 *
 * Her görev aşaması bir veya daha fazla "alıştırma" (task) içerir.
 * Alıştırma türleri:
 *   order       — öğeleri doğru sıraya koyma
 *   numeric     — sayısal cevaplı sorular (birim dönüşümü, hesap)
 *   select-row  — tablodaki hatalı satırı bulma
 *   choice      — çoktan seçmeli (puanlı veya puansız)
 *   circuit     — elektronik laboratuvarında hedefe uygun devre kurma (Aşama 6)
 *   design      — uzay aracı tasarımı, görev kurallarına göre (Aşama 7)
 *
 * Bu dosya sadece kontrol eder ve puan hesaplar; ekrana çizmez.
 * Puanlama kuralları (öğretici, cezalandırıcı değil):
 *   - İlk denemede doğru: 100
 *   - Her yanlış deneme puanı düşürür ama oyuncu denemeye devam edebilir
 *   - İpucu kullanmak puandan 15 düşürür
 */

export const HINT_PENALTY = 15;
export const TASK_TYPES = ["order", "numeric", "select-row", "choice", "circuit", "design"];

const clamp = (value) => Math.max(0, Math.min(100, Math.round(value)));

/**
 * Türkçe yazılmış sayıları okur.
 *   "7,67" → 7.67    "400.000" → 400000    "400 000" → 400000    "1e3" → 1000
 * Okunamazsa NaN döner.
 */
export function parseNumber(text) {
  let value = String(text ?? "").trim().replace(/\s+/g, "");
  if (!value) return NaN;
  // "400.000" veya "1.250.000" gibi binlik ayraçlı yazım
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(value)) value = value.replace(/\./g, "");
  value = value.replace(",", ".");
  if (!/^-?\d*\.?\d+(e-?\d+)?$/i.test(value)) return NaN;
  return Number(value);
}

// ---------- order ----------

/** answer: öğe indekslerinin oyuncunun sıraladığı hâli. Doğru sıra 0,1,2,... */
export function checkOrder(task, answer) {
  const correctPositions = answer.map((itemIndex, position) => itemIndex === position);
  return {
    correct: correctPositions.every(Boolean),
    correctPositions,
    correctCount: correctPositions.filter(Boolean).length,
  };
}

/** Sıralama puanı: her yanlış kontrol −20 */
export function scoreOrder(wrongAttempts, hintUsed) {
  return clamp(100 - wrongAttempts * 20 - (hintUsed ? HINT_PENALTY : 0));
}

// ---------- numeric ----------

export function checkNumeric(question, rawAnswer) {
  const value = parseNumber(rawAnswer);
  if (Number.isNaN(value)) return { valid: false, correct: false };
  const tolerance = question.tolerance ?? 0;
  const correct = Math.abs(value - question.answer) <= Math.max(tolerance, 1e-9);
  return { valid: true, correct, value };
}

/**
 * Sayısal sorular puanı: soru başına ilk denemede tam, ikinci denemede yarım puan.
 * results: [{ correct, attempts, hintUsed }]
 */
export function scoreNumeric(results) {
  if (results.length === 0) return 0;
  const perQuestion = results.map((r) => {
    if (!r.correct) return 0;
    const base = r.attempts <= 1 ? 100 : 50;
    return base - (r.hintUsed ? HINT_PENALTY : 0);
  });
  return clamp(perQuestion.reduce((a, b) => a + b, 0) / results.length);
}

// ---------- select-row ----------

export function checkSelectRow(task, rowIndex) {
  return { correct: rowIndex === task.faultyIndex };
}

/** Satır seçme puanı: her yanlış deneme −35 */
export function scoreSelectRow(wrongAttempts, hintUsed) {
  return clamp(100 - wrongAttempts * 35 - (hintUsed ? HINT_PENALTY : 0));
}

// ---------- choice ----------

export function checkChoice(task, optionIndex) {
  if (task.graded === false) return { correct: true };
  return { correct: optionIndex === task.correctIndex };
}

/** Seçmeli soru puanı: ilk deneme 100, ikinci 50, sonrası 0 */
export function scoreChoice(wrongAttempts, hintUsed) {
  const base = wrongAttempts === 0 ? 100 : wrongAttempts === 1 ? 50 : 0;
  return clamp(base - (hintUsed ? HINT_PENALTY : 0));
}

// ---------- circuit ----------

/**
 * Devre hedefini kontrol eder.
 * goal: { ledCurrentMinMa, ledCurrentMaxMa, idealMinMa, idealMaxMa }
 * solution: solveCircuit() çıktısı
 */
export function checkCircuitGoal(goal, solution) {
  const ma = solution.current * 1000;
  const ledBurnt = solution.elements.some((e) => e.state === "burnt");
  const correct = solution.status === "ok" && !ledBurnt && ma >= goal.ledCurrentMinMa && ma <= goal.ledCurrentMaxMa;
  const ideal = correct && ma >= (goal.idealMinMa ?? goal.ledCurrentMinMa) && ma <= (goal.idealMaxMa ?? goal.ledCurrentMaxMa);
  return { correct, ideal, currentMa: ma, ledBurnt };
}

/** Devre puanı: ideal aralık 100, kabul aralığı 85; her başarısız test −20 */
export function scoreCircuit(failedTests, hintUsed, ideal) {
  return clamp((ideal ? 100 : 85) - failedTests * 20 - (hintUsed ? HINT_PENALTY : 0));
}

/** İçerik dosyasındaki bir alıştırmanın yapısı geçerli mi? (sistem kontrolü için) */
export function validateTask(task) {
  const problems = [];
  if (!task.id) problems.push("id yok");
  if (!TASK_TYPES.includes(task.type)) problems.push(`bilinmeyen tür: ${task.type}`);
  if (task.type === "order") {
    const n = task.items?.length ?? 0;
    const order = task.initialOrder ?? [];
    if (n < 2) problems.push("en az 2 öğe gerekli");
    if (order.length !== n || [...order].sort((a, b) => a - b).some((v, i) => v !== i)) problems.push("initialOrder geçersiz");
    if (order.every((v, i) => v === i)) problems.push("başlangıç sırası zaten doğru");
  }
  if (task.type === "numeric") {
    if (!task.questions?.length) problems.push("soru yok");
    for (const q of task.questions ?? []) if (typeof q.answer !== "number") problems.push(`${q.id}: cevap sayı değil`);
  }
  if (task.type === "select-row" && !(task.faultyIndex >= 0 && task.faultyIndex < (task.rows?.length ?? 0))) problems.push("faultyIndex geçersiz");
  if (task.type === "choice" && task.graded !== false && !(task.correctIndex >= 0 && task.correctIndex < (task.options?.length ?? 0))) problems.push("correctIndex geçersiz");
  if (task.type === "circuit") {
    const g = task.goal ?? {};
    if (!(g.ledCurrentMinMa < g.ledCurrentMaxMa)) problems.push("goal akım aralığı geçersiz");
    if (!task.voltage) problems.push("voltage yok");
    if (!task.elements?.length) problems.push("elements yok");
  }
  if (task.type === "design") {
    if (!task.constraints) problems.push("constraints yok");
    if (!task.bodyId) problems.push("bodyId yok");
    if (!task.allowedParts?.length) problems.push("allowedParts yok");
  }
  return problems;
}
