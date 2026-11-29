/**
 * task-views.js — Görev alıştırmalarının ekranları
 *
 * Her alıştırma türü için bir çizim fonksiyonu var. Ortak arayüz:
 *
 *   const view = renderTask(container, task, { saved, onDone });
 *   view.destroy();
 *
 *   saved  : daha önce kaydedilmiş sonuç (görev yarıda bırakılıp dönüldüyse)
 *   onDone : alıştırma bitince çağrılır → onDone({ score, value?, details? })
 *   context: oyun verisi (tasarım alıştırması parça kataloğunu buradan alır)
 *
 * Kontrol ve puanlama systems/tasks.js'te; burada sadece etkileşim var.
 */

import {
  checkOrder, scoreOrder,
  checkNumeric, scoreNumeric, parseNumber,
  checkSelectRow, scoreSelectRow,
  checkChoice, scoreChoice,
  checkCircuitGoal, scoreCircuit,
  HINT_PENALTY,
} from "../../systems/tasks.js";
import { scoreDesign } from "../../systems/spacecraft.js";
import { createCircuitBoard } from "../components/circuit-board.js";
import { createSpacecraftDesigner } from "../components/spacecraft-designer.js";
import { escapeHtml, formatNumber } from "../components/dom.js";
import { ICONS } from "../components/icons.js";

// ---------- Ortak parçalar ----------

function shell(task, body) {
  return `
    <div class="task" data-task="${escapeHtml(task.id)}">
      <div class="task-head">
        <h3>${escapeHtml(task.title)}</h3>
        ${task.hint ? `<button type="button" class="link-button task-hint-btn" data-hint>İpucu (−${HINT_PENALTY} puan)</button>` : ""}
      </div>
      ${task.prompt ? `<p class="task-prompt">${escapeHtml(task.prompt)}</p>` : ""}
      ${task.hint ? `<p class="task-hint" hidden>${ICONS.research}<span>${escapeHtml(task.hint)}</span></p>` : ""}
      <div class="task-body">${body}</div>
      <p class="task-feedback" role="status" aria-live="polite"></p>
      <div class="task-explanation" hidden></div>
    </div>`;
}

function setupHint(root, onUse) {
  const button = root.querySelector("[data-hint]");
  if (!button) return;
  button.addEventListener("click", () => {
    root.querySelector(".task-hint").hidden = false;
    button.remove();
    onUse();
  });
}

function feedback(root, text, kind = "") {
  const el = root.querySelector(".task-feedback");
  el.className = `task-feedback ${kind ? `is-${kind}` : ""}`;
  el.textContent = text;
}

function showExplanation(root, task, score) {
  root.querySelector("[data-hint]")?.remove();
  const box = root.querySelector(".task-explanation");
  const scoreText = typeof score === "number" ? `<span class="task-score mono">${score} / 100</span>` : "";
  box.innerHTML = `
    <div class="task-explanation-head">${ICONS.check}<strong>Tamamlandı</strong>${scoreText}</div>
    ${task.explanation ? `<p>${escapeHtml(task.explanation)}</p>` : ""}`;
  box.hidden = false;
}

// ---------- Sıralama ----------

function renderOrder(container, task, { saved, onDone }) {
  let order = saved ? task.items.map((_, i) => i) : [...task.initialOrder];
  let wrongAttempts = 0;
  let hintUsed = false;
  let solved = Boolean(saved);
  let marks = null; // son kontroldeki doğru/yanlış konumlar

  container.innerHTML = shell(task, `
    <ol class="order-list"></ol>
    <div class="task-actions"><button type="button" class="btn btn-primary" data-check>Kontrol et</button></div>`);
  const root = container.querySelector(".task");
  const list = root.querySelector(".order-list");

  function drawList() {
    list.innerHTML = order.map((itemIndex, position) => {
      const mark = marks ? (marks[position] ? "is-right" : "is-wrong") : "";
      return `
        <li class="order-item ${solved ? "is-right" : mark}">
          <span class="order-num mono">${position + 1}</span>
          <span class="order-text">${escapeHtml(task.items[itemIndex])}</span>
          ${solved ? "" : `
            <span class="order-buttons">
              <button type="button" class="icon-btn" data-move="-1" data-pos="${position}" aria-label="Yukarı taşı" ${position === 0 ? "disabled" : ""}>▲</button>
              <button type="button" class="icon-btn" data-move="1" data-pos="${position}" aria-label="Aşağı taşı" ${position === order.length - 1 ? "disabled" : ""}>▼</button>
            </span>`}
        </li>`;
    }).join("");
  }

  function finish(score) {
    solved = true;
    drawList();
    root.querySelector(".task-actions").remove();
    feedback(root, "");
    showExplanation(root, task, score);
  }

  root.addEventListener("click", (event) => {
    const move = event.target.closest("[data-move]");
    if (move && !solved) {
      const pos = Number(move.dataset.pos);
      const target = pos + Number(move.dataset.move);
      [order[pos], order[target]] = [order[target], order[pos]];
      marks = null;
      feedback(root, "");
      drawList();
      list.querySelectorAll(`[data-pos="${target}"]`)[move.dataset.move === "-1" ? 0 : 1]?.focus();
      return;
    }
    if (event.target.closest("[data-check]") && !solved) {
      const result = checkOrder(task, order);
      if (result.correct) {
        const score = scoreOrder(wrongAttempts, hintUsed);
        finish(score);
        onDone({ score, details: { wrongAttempts, hintUsed } });
      } else {
        wrongAttempts += 1;
        marks = result.correctPositions;
        drawList();
        feedback(root, `${task.items.length} adımdan ${result.correctCount} tanesi doğru yerde. Kırmızı olanların yerini değiştir.`, "wrong");
      }
    }
  });
  setupHint(root, () => (hintUsed = true));

  drawList();
  if (saved) finish(saved.score);
  return { destroy() {} };
}

// ---------- Sayısal sorular ----------

function renderNumeric(container, task, { saved, onDone }) {
  const MAX_ATTEMPTS = 2;
  const state = task.questions.map((q) => ({ attempts: 0, correct: false, done: false, hintUsed: false }));
  if (saved?.details?.questions) saved.details.questions.forEach((s, i) => Object.assign(state[i], s, { done: true }));

  const rows = task.questions.map((q, i) => `
    <li class="num-q" data-q="${i}">
      <p class="num-prompt"><span class="mono num-index">${i + 1}</span>${escapeHtml(q.prompt)}</p>
      <div class="num-input-row">
        <input type="text" inputmode="decimal" autocomplete="off" aria-label="Soru ${i + 1} cevabı" id="num-${task.id}-${i}">
        <span class="num-unit">${escapeHtml(q.unit ?? "")}</span>
        <button type="button" class="btn" data-check-q="${i}">Kontrol</button>
        ${q.hint ? `<button type="button" class="link-button" data-hint-q="${i}">İpucu</button>` : ""}
      </div>
      ${q.hint ? `<p class="task-hint" data-hint-text="${i}" hidden>${ICONS.research}<span>${escapeHtml(q.hint)}</span></p>` : ""}
      <p class="num-feedback" role="status"></p>
    </li>`).join("");

  container.innerHTML = shell({ ...task, hint: null }, `<ol class="num-list">${rows}</ol>`);
  const root = container.querySelector(".task");

  function lockQuestion(i) {
    const q = task.questions[i];
    const s = state[i];
    const li = root.querySelector(`[data-q="${i}"]`);
    li.classList.add(s.correct ? "is-right" : "is-wrong");
    li.querySelector("input").disabled = true;
    li.querySelector(`[data-check-q="${i}"]`)?.remove();
    li.querySelector(`[data-hint-q="${i}"]`)?.remove();
    if (!li.querySelector("input").value) li.querySelector("input").value = formatNumber(q.answer);
    const fb = li.querySelector(".num-feedback");
    fb.className = `num-feedback ${s.correct ? "is-right" : "is-wrong"}`;
    fb.textContent = s.correct
      ? `Doğru! ${q.explanation ?? ""}`
      : `Doğru cevap: ${formatNumber(q.answer)} ${q.unit ?? ""}. ${q.explanation ?? ""}`;
  }

  function checkAllDone() {
    if (!state.every((s) => s.done)) return;
    const score = scoreNumeric(state);
    const correctCount = state.filter((s) => s.correct).length;
    feedback(root, `${task.questions.length} sorudan ${correctCount} tanesini doğru yanıtladın.`, correctCount === task.questions.length ? "right" : "");
    showExplanation(root, task, score);
    if (!saved) onDone({ score, details: { questions: state.map(({ attempts, correct, hintUsed }) => ({ attempts, correct, hintUsed })) } });
  }

  root.addEventListener("click", (event) => {
    const hintBtn = event.target.closest("[data-hint-q]");
    if (hintBtn) {
      const i = Number(hintBtn.dataset.hintQ);
      state[i].hintUsed = true;
      root.querySelector(`[data-hint-text="${i}"]`).hidden = false;
      hintBtn.remove();
      return;
    }
    const checkBtn = event.target.closest("[data-check-q]");
    if (!checkBtn) return;
    const i = Number(checkBtn.dataset.checkQ);
    const li = root.querySelector(`[data-q="${i}"]`);
    const input = li.querySelector("input");
    const fb = li.querySelector(".num-feedback");
    const result = checkNumeric(task.questions[i], input.value);
    if (!result.valid) {
      fb.className = "num-feedback is-error";
      fb.textContent = "Önce bir sayı yaz (ör. 7,5 ya da 1200).";
      input.focus();
      return;
    }
    state[i].attempts += 1;
    if (result.correct || state[i].attempts >= MAX_ATTEMPTS) {
      state[i].correct = result.correct;
      state[i].done = true;
      lockQuestion(i);
      checkAllDone();
    } else {
      fb.className = "num-feedback is-wrong";
      fb.textContent = `Bu doğru değil. ${MAX_ATTEMPTS - state[i].attempts} deneme hakkın kaldı.`;
      input.select();
    }
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches("input")) {
      const i = event.target.closest("[data-q]").dataset.q;
      root.querySelector(`[data-check-q="${i}"]`)?.click();
    }
  });
  root.addEventListener("input", (event) => {
    if (event.target.matches("input")) {
      const fb = event.target.closest("[data-q]").querySelector(".num-feedback");
      if (fb.classList.contains("is-error")) fb.textContent = "";
    }
  });

  if (saved) {
    state.forEach((_, i) => lockQuestion(i));
    checkAllDone();
  }
  return { destroy() {} };
}

// ---------- Tablodan satır seçme ----------

function renderSelectRow(container, task, { saved, onDone }) {
  let selected = null;
  let wrongAttempts = 0;
  let hintUsed = false;
  const wrongRows = new Set();
  let solved = Boolean(saved);

  const head = task.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join("");
  const body = task.rows.map((row, i) => `
    <tr class="select-row" data-row="${i}" tabindex="0" role="radio" aria-checked="false">
      <td class="select-cell"><span class="radio-dot"></span></td>
      ${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}
    </tr>`).join("");

  container.innerHTML = shell(task, `
    <div class="table-wrap"><table class="data-table telemetry-table" role="radiogroup" aria-label="${escapeHtml(task.title)}">
      <thead><tr><th class="select-cell"></th>${head}</tr></thead><tbody>${body}</tbody>
    </table></div>
    <div class="task-actions"><button type="button" class="btn btn-primary" data-check>Kontrol et</button></div>`);
  const root = container.querySelector(".task");

  function drawSelection() {
    root.querySelectorAll(".select-row").forEach((tr) => {
      const i = Number(tr.dataset.row);
      tr.classList.toggle("is-selected", i === selected);
      tr.classList.toggle("is-wrong", wrongRows.has(i));
      tr.classList.toggle("is-right", solved && i === task.faultyIndex);
      tr.setAttribute("aria-checked", String(i === selected));
    });
  }

  function finish(score) {
    solved = true;
    selected = task.faultyIndex;
    drawSelection();
    root.querySelector(".task-actions")?.remove();
    feedback(root, "Hatalı ölçümü buldun!", "right");
    showExplanation(root, task, score);
  }

  function choose(tr) {
    if (solved || !tr) return;
    selected = Number(tr.dataset.row);
    feedback(root, "");
    drawSelection();
  }

  root.addEventListener("click", (event) => {
    choose(event.target.closest(".select-row"));
    if (event.target.closest("[data-check]") && !solved) {
      if (selected === null) {
        feedback(root, "Önce bir satır seç.", "error");
        return;
      }
      if (checkSelectRow(task, selected).correct) {
        const score = scoreSelectRow(wrongAttempts, hintUsed);
        finish(score);
        onDone({ score, details: { wrongAttempts, hintUsed } });
      } else {
        wrongAttempts += 1;
        wrongRows.add(selected);
        selected = null;
        drawSelection();
        feedback(root, "Bu ölçüm normal görünüyor. Başka bir satıra bak.", "wrong");
      }
    }
  });
  root.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches(".select-row")) {
      event.preventDefault();
      choose(event.target);
    }
  });
  setupHint(root, () => (hintUsed = true));

  if (saved) finish(saved.score);
  return { destroy() {} };
}

// ---------- Çoktan seçmeli ----------

function renderChoice(container, task, { saved, onDone }) {
  const graded = task.graded !== false;
  let selected = saved?.optionIndex ?? null;
  let wrongAttempts = 0;
  let hintUsed = false;
  const wrongOptions = new Set();
  let solved = Boolean(saved);
  const name = `choice-${task.id}`;

  const options = task.options.map((option, i) => `
    <label class="choice-option" data-option="${i}">
      <input type="radio" name="${name}" value="${i}">
      <span>${escapeHtml(option)}</span>
    </label>`).join("");

  container.innerHTML = shell(task, `
    <div class="choice-list" role="radiogroup">${options}</div>
    <div class="task-actions"><button type="button" class="btn btn-primary" data-check>${graded ? "Cevapla" : "Seç"}</button></div>`);
  const root = container.querySelector(".task");

  function draw() {
    root.querySelectorAll(".choice-option").forEach((label) => {
      const i = Number(label.dataset.option);
      const input = label.querySelector("input");
      input.checked = i === selected;
      input.disabled = solved || wrongOptions.has(i);
      label.classList.toggle("is-wrong", wrongOptions.has(i));
      label.classList.toggle("is-right", solved && i === selected);
    });
  }

  function finish(score) {
    solved = true;
    draw();
    root.querySelector(".task-actions")?.remove();
    if (graded) {
      feedback(root, "Doğru karar!", "right");
      showExplanation(root, task, score);
    } else {
      feedback(root, `Seçimin kaydedildi: ${task.options[selected]}`, "right");
    }
  }

  root.addEventListener("change", (event) => {
    if (event.target.name === name) {
      selected = Number(event.target.value);
      feedback(root, "");
    }
  });
  root.addEventListener("click", (event) => {
    if (!event.target.closest("[data-check]") || solved) return;
    if (selected === null) {
      feedback(root, "Önce bir seçenek işaretle.", "error");
      return;
    }
    if (checkChoice(task, selected).correct) {
      const score = graded ? scoreChoice(wrongAttempts, hintUsed) : undefined;
      finish(score);
      onDone({ score, optionIndex: selected, value: task.options[selected], details: { wrongAttempts, hintUsed } });
    } else {
      wrongAttempts += 1;
      wrongOptions.add(selected);
      selected = null;
      draw();
      feedback(root, "Bu en iyi çözüm değil. Bir daha düşün.", "wrong");
    }
  });
  setupHint(root, () => (hintUsed = true));

  draw();
  if (saved) finish(saved.score);
  return { destroy() {} };
}

// ---------- Devre kurma (elektronik laboratuvarı) ----------

function renderCircuit(container, task, { saved, onDone }) {
  let failedTests = 0;
  let hintUsed = false;
  const goal = task.goal;
  const goalText = `LED akımı <strong>${goal.ledCurrentMinMa}–${goal.ledCurrentMaxMa} mA</strong> arasında olmalı` +
    (goal.idealMinMa ? ` (en iyisi ${goal.idealMinMa}–${goal.idealMaxMa} mA)` : "") + ". LED yanmamalı.";

  container.innerHTML = shell(task, `
    <p class="task-goal">${ICONS.missions}<span>${goalText}</span></p>
    <div class="task-board"></div>
    <div class="task-actions"><button type="button" class="btn btn-primary" data-test>Devreyi test et</button></div>`);
  const root = container.querySelector(".task");

  const startElements = saved?.circuit
    ? saved.circuit.elements.map((e, i) => ({ ...e, locked: task.elements[i]?.locked, fixedValue: task.elements[i]?.fixedValue }))
    : task.elements;
  const board = createCircuitBoard(root.querySelector(".task-board"), {
    voltage: saved?.circuit?.voltage ?? task.voltage,
    voltageOptions: task.voltageOptions ?? null,
    elements: startElements,
    palette: task.palette ?? [],
    maxElements: task.maxElements ?? 4,
    resistorOptions: task.resistorOptions,
    onChange: () => {
      const fb = root.querySelector(".task-feedback");
      if (fb && fb.classList.contains("is-wrong")) feedback(root, "");
    },
  });

  function finish(score, currentMa) {
    board.setLocked(true);
    root.querySelector(".task-actions")?.remove();
    feedback(root, `Devre çalışıyor: LED akımı ${currentMa.toFixed(1).replace(".", ",")} mA.`, "right");
    showExplanation(root, task, score);
  }

  root.addEventListener("click", (event) => {
    if (!event.target.closest("[data-test]")) return;
    const solution = board.getSolution();
    const check = checkCircuitGoal(goal, solution);
    const ma = check.currentMa.toFixed(1).replace(".", ",");
    if (check.correct) {
      const score = scoreCircuit(failedTests, hintUsed, check.ideal);
      finish(score, check.currentMa);
      onDone({ score, circuit: board.getCircuit(), details: { failedTests, hintUsed, currentMa: check.currentMa, ideal: check.ideal } });
      return;
    }
    failedTests += 1;
    let message;
    if (check.ledBurnt) message = `LED yandı! Akım ${ma} mA, çok yüksek. Daha büyük bir direnç dene.`;
    else if (solution.status === "open") message = "Devre açık, akım akmıyor.";
    else if (solution.status === "short") message = "Kısa devre! Akımı sınırlayacak bir direnç gerekli.";
    else if (check.currentMa < goal.ledCurrentMinMa) message = `Akım ${ma} mA: hedefin altında. LED çok sönük kalıyor; direnci küçült.`;
    else message = `Akım ${ma} mA: hedefin üstünde. LED'in ömrü kısalır; direnci büyüt.`;
    feedback(root, message, "wrong");
  });
  setupHint(root, () => (hintUsed = true));

  if (saved) {
    finish(saved.score, saved.details?.currentMa ?? board.getSolution().current * 1000);
  }
  return { destroy: () => board.destroy() };
}

// ---------- Uzay aracı tasarımı ----------

const CRITERIA_LABELS = { technical: "Teknik", requirements: "Gereksinimler", design: "Denge (kütle merkezi)", cost: "Maliyet", energy: "Enerji" };

function renderDesign(container, task, { saved, onDone, context }) {
  let failedSubmissions = 0;
  let hintUsed = false;
  const rules = task.constraints;
  const ruleItems = [
    rules.maxMassKg ? `Toplam kütle en fazla <strong>${String(rules.maxMassKg).replace(".", ",")} kg</strong>` : null,
    rules.maxComOffsetCm ? `Kütle merkezi, geometrik merkezden en fazla <strong>${String(rules.maxComOffsetCm).replace(".", ",")} cm</strong> uzakta` : null,
    rules.budget ? `Bütçe en fazla <strong>${formatNumber(rules.budget)} kredi</strong>` : null,
    ...(rules.required ?? []).map((r) => escapeHtml(r.label)),
    rules.requirePowerBalance ? "Güneşte üretilen enerji, tüketimden az olmamalı" : null,
  ].filter(Boolean);

  container.innerHTML = shell(task, `
    <div class="task-rules">
      <h4>Görev kuralları</h4>
      <ul>${ruleItems.map((r) => `<li>${ICONS.check}<span>${r}</span></li>`).join("")}</ul>
    </div>
    <div class="task-designer"></div>
    <div class="task-actions"><button type="button" class="btn btn-primary" data-submit>Tasarımı teste gönder</button></div>`);
  const root = container.querySelector(".task");
  const catalog = context.data.components.components;

  const designer = createSpacecraftDesigner(root.querySelector(".task-designer"), {
    catalog,
    categories: context.data.components.categories,
    unlockedTechs: null,
    allowedParts: task.allowedParts,
    bodyLocked: true,
    design: saved?.design ?? { bodyId: task.bodyId, stack: [...(task.initialStack ?? [])], faces: [], wings: [], wrap: [] },
    constraints: rules,
  });

  function finish(result) {
    designer.setLocked(true);
    root.querySelector(".task-actions")?.remove();
    const rows = Object.entries(result.criteria)
      .filter(([k]) => task.reportCriteria?.includes(k) ?? true)
      .map(([k, v]) => `<li><span>${CRITERIA_LABELS[k]}</span><span class="mono">${v}</span></li>`).join("");
    feedback(root, "Tasarım tüm testlerden geçti!", "right");
    showExplanation(root, task, result.score);
    root.querySelector(".task-explanation").insertAdjacentHTML("beforeend", `<ul class="criteria-mini">${rows}</ul>`);
  }

  root.addEventListener("click", (event) => {
    if (!event.target.closest("[data-submit]")) return;
    const failed = designer.getChecks().filter((c) => c.hard && !c.ok);
    if (failed.length) {
      failedSubmissions += 1;
      feedback(root, `Test başarısız: ${failed.map((c) => c.label).join(" · ")}. Sağdaki kontrollere bak ve tasarımı düzelt.`, "wrong");
      return;
    }
    const criteria = scoreDesign(designer.getSummary(), rules, failedSubmissions, hintUsed);
    const used = task.reportCriteria ?? Object.keys(criteria);
    const score = Math.round(used.reduce((sum, k) => sum + criteria[k], 0) / used.length);
    const result = { score, criteria, design: designer.getDesign(), details: { failedSubmissions, hintUsed } };
    finish(result);
    onDone(result);
  });
  setupHint(root, () => (hintUsed = true));

  if (saved) finish(saved);
  return { destroy: () => designer.destroy() };
}

// ---------- Dağıtıcı ----------

const RENDERERS = {
  order: renderOrder,
  numeric: renderNumeric,
  "select-row": renderSelectRow,
  choice: renderChoice,
  circuit: renderCircuit,
  design: renderDesign,
};

export function renderTask(container, task, options) {
  const renderer = RENDERERS[task.type];
  if (!renderer) {
    container.innerHTML = `<p class="form-error">Bilinmeyen alıştırma türü: ${escapeHtml(task.type)}</p>`;
    return { destroy() {} };
  }
  return renderer(container, task, options);
}

export { parseNumber };
