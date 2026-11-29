/**
 * circuit-board.js — Devre tahtası (elektronik laboratuvarı bileşeni)
 *
 * Bir pil ve ona seri bağlı elemanlardan oluşan devreyi kurmaya, değerleri
 * değiştirmeye ve ölçmeye yarar. Şema SVG olarak çizilir; akım varken
 * kablolarda akım yönünü gösteren hareketli noktalar görünür.
 *
 * Hem serbest laboratuvarda hem görevlerde (circuit alıştırması) kullanılır:
 *
 *   const board = createCircuitBoard(container, {
 *     voltage: 9, voltageOptions: [1.5, 3, 9],      // seçenek yoksa pil sabit
 *     elements: [{ type: "led", color: "red", locked: true }, ...],
 *     palette: ["resistor", "led", "switch", "parallel"],  // eklenebilecekler ([] = ekleme yok)
 *     maxElements: 5,
 *     onChange: (circuit, solution) => {},
 *   });
 *   board.getCircuit(); board.getSolution(); board.setLocked(true); board.destroy();
 */

import { solveCircuit, LED_TYPES, RESISTOR_VALUES, BATTERY_VOLTAGES, formatOhms } from "../../systems/circuit.js";
import { escapeHtml } from "./dom.js";

let uidCounter = 0;
const uid = () => `el-${++uidCounter}`;

const ELEMENT_NAMES = { resistor: "Direnç", led: "LED", switch: "Anahtar", parallel: "Paralel direnç çifti" };
const DEFAULTS = {
  resistor: () => ({ type: "resistor", ohms: 470 }),
  led: () => ({ type: "led", color: "red" }),
  switch: () => ({ type: "switch", closed: true }),
  parallel: () => ({ type: "parallel", ohms: [220, 220] }),
};

const fmt = (n, digits = 2) => n.toFixed(digits).replace(".", ",");
const fmtV = (v) => `${fmt(v, 2)} V`;
const fmtMa = (a) => `${fmt(a * 1000, 1)} mA`;
const fmtW = (w) => (w < 0.01 ? `${fmt(w * 1000, 1)} mW` : `${fmt(w, 3)} W`);
const LED_STATE_LABELS = { off: "Sönük (akım yok)", dim: "Çok sönük", normal: "Normal parlaklık", bright: "Fazla parlak", burnt: "Yandı" };
const STATUS_LABELS = { ok: "Devre kapalı, akım akıyor", open: "Açık devre: akım yok", short: "KISA DEVRE", "no-flow": "Gerilim yetersiz: akım yok" };

// ---------- Şema çizimi ----------

const TOP = 70;
const BOTTOM = 210;
const LEFT = 70;
const RIGHT = 720;

function symbolResistor(cx, y, w = 56) {
  const x0 = cx - w / 2;
  const step = w / 8;
  let d = `M${x0} ${y}`;
  for (let i = 0; i < 8; i++) d += ` L${x0 + step * (i + 0.5)} ${y + (i % 2 === 0 ? -9 : 9)}`;
  d += ` L${x0 + w} ${y}`;
  return `<path class="sch-symbol" d="${d}"/>`;
}

function symbolLed(cx, y, element, result) {
  const led = LED_TYPES[element.color] ?? LED_TYPES.red;
  const state = result?.state ?? "off";
  const glowOpacity = { off: 0, dim: 0.25, normal: 0.75, bright: 1, burnt: 0 }[state];
  const burnt = state === "burnt";
  return `
    <circle class="led-glow ${state === "bright" ? "is-flicker" : ""}" cx="${cx}" cy="${y}" r="26" fill="${led.color}" opacity="${glowOpacity}"/>
    <path class="sch-symbol ${burnt ? "is-burnt" : ""}" d="M${cx - 12} ${y - 13} L${cx - 12} ${y + 13} L${cx + 10} ${y} Z" fill="${burnt ? "#333c4a" : glowOpacity > 0 ? led.color : "none"}"/>
    <line class="sch-symbol" x1="${cx + 10}" y1="${y - 13}" x2="${cx + 10}" y2="${y + 13}"/>
    <path class="sch-symbol sch-thin" d="M${cx + 2} ${y - 16} l7 -9 M${cx + 9} ${y - 25} l-4 1 M${cx + 9} ${y - 25} l0 4 M${cx + 10} ${y - 12} l7 -9 M${cx + 17} ${y - 21} l-4 1 M${cx + 17} ${y - 21} l0 4"/>
    ${burnt ? `<path class="sch-burnt" d="M${cx - 14} ${y - 14} L${cx + 14} ${y + 14} M${cx + 14} ${y - 14} L${cx - 14} ${y + 14}"/>` : ""}
    <line class="sch-wire" x1="${cx - 28}" y1="${y}" x2="${cx - 12}" y2="${y}"/>
    <line class="sch-wire" x1="${cx + 10}" y1="${y}" x2="${cx + 28}" y2="${y}"/>`;
}

function symbolSwitch(cx, y, element) {
  const end = element.closed ? `${cx + 16} ${y}` : `${cx + 12} ${y - 20}`;
  return `
    <line class="sch-wire" x1="${cx - 28}" y1="${y}" x2="${cx - 16}" y2="${y}"/>
    <circle class="sch-node" cx="${cx - 16}" cy="${y}" r="3.5"/>
    <circle class="sch-node" cx="${cx + 16}" cy="${y}" r="3.5"/>
    <path class="sch-symbol" d="M${cx - 16} ${y} L${end}"/>
    <line class="sch-wire" x1="${cx + 16}" y1="${y}" x2="${cx + 28}" y2="${y}"/>`;
}

function symbolParallel(cx, y) {
  const x0 = cx - 34;
  const x1 = cx + 34;
  return `
    <path class="sch-wire" d="M${x0} ${y} L${x0} ${y - 22} L${cx - 24} ${y - 22} M${cx + 24} ${y - 22} L${x1} ${y - 22} L${x1} ${y}
             M${x0} ${y} L${x0} ${y + 22} L${cx - 24} ${y + 22} M${cx + 24} ${y + 22} L${x1} ${y + 22} L${x1} ${y}"/>
    <circle class="sch-node" cx="${x0}" cy="${y}" r="3"/><circle class="sch-node" cx="${x1}" cy="${y}" r="3"/>
    ${symbolResistor(cx, y - 22, 48)}
    ${symbolResistor(cx, y + 22, 48)}`;
}

function drawSchematic(voltage, elements, solution) {
  const n = elements.length;
  const span = RIGHT - 60 - (LEFT + 70);
  const slot = n ? span / n : span;
  const centers = elements.map((_, i) => LEFT + 70 + slot * (i + 0.5));
  const flowing = solution.current > 0 && (solution.status === "ok" || solution.status === "short");
  // Akım hızı: daha fazla akım → daha hızlı noktalar (görsel, ölçekli değil)
  const duration = flowing ? Math.max(0.35, Math.min(6, 0.12 / Math.max(solution.current, 0.001))) : 0;

  // Üst kablo: elemanların arasındaki parçalar
  const half = (el) => (el.type === "parallel" ? 34 : 28);
  let wires = "";
  let x = LEFT;
  elements.forEach((el, i) => {
    wires += `<line class="sch-wire" x1="${x}" y1="${TOP}" x2="${centers[i] - half(el)}" y2="${TOP}"/>`;
    x = centers[i] + half(el);
  });
  wires += `<line class="sch-wire" x1="${x}" y1="${TOP}" x2="${RIGHT}" y2="${TOP}"/>`;
  wires += `<path class="sch-wire" d="M${RIGHT} ${TOP} L${RIGHT} ${BOTTOM} L${LEFT} ${BOTTOM} L${LEFT} ${(TOP + BOTTOM) / 2 + 14}"/>`;
  wires += `<line class="sch-wire" x1="${LEFT}" y1="${TOP}" x2="${LEFT}" y2="${(TOP + BOTTOM) / 2 - 14}"/>`;

  const symbols = elements.map((el, i) => {
    const cx = centers[i];
    const result = solution.elements[i];
    let body = "";
    if (el.type === "resistor") body = symbolResistor(cx, TOP);
    if (el.type === "led") body = symbolLed(cx, TOP, el, result);
    if (el.type === "switch") body = symbolSwitch(cx, TOP, el);
    if (el.type === "parallel") body = symbolParallel(cx, TOP);
    const label =
      el.type === "resistor" ? formatOhms(el.ohms) :
      el.type === "led" ? (LED_TYPES[el.color] ?? LED_TYPES.red).name :
      el.type === "switch" ? (el.closed ? "Kapalı" : "Açık") :
      `${formatOhms(el.ohms[0])} ‖ ${formatOhms(el.ohms[1])}`;
    const labelY = el.type === "parallel" ? TOP + 50 : TOP + 40;
    const warn = result?.warning ? "is-warning" : "";
    return `
      <g class="sch-element ${warn}">
        ${body}
        <text class="sch-label" x="${cx}" y="${labelY}" text-anchor="middle">${escapeHtml(label)}</text>
        <text class="sch-value" x="${cx}" y="${labelY + 17}" text-anchor="middle">${result ? fmtV(result.voltage) : ""}</text>
      </g>`;
  }).join("");

  const mid = (TOP + BOTTOM) / 2;
  const battery = `
    <line class="sch-plate" x1="${LEFT - 18}" y1="${mid - 14}" x2="${LEFT + 18}" y2="${mid - 14}"/>
    <line class="sch-plate sch-plate-short" x1="${LEFT - 10}" y1="${mid - 4}" x2="${LEFT + 10}" y2="${mid - 4}"/>
    <line class="sch-plate" x1="${LEFT - 18}" y1="${mid + 6}" x2="${LEFT + 18}" y2="${mid + 6}"/>
    <line class="sch-plate sch-plate-short" x1="${LEFT - 10}" y1="${mid + 14}" x2="${LEFT + 10}" y2="${mid + 14}"/>
    <text class="sch-plus" x="${LEFT + 24}" y="${mid - 18}">+</text>
    <text class="sch-label" x="${LEFT - 26}" y="${mid + 5}" text-anchor="end">${fmt(voltage, voltage % 1 ? 1 : 0)} V</text>`;

  const flow = flowing
    ? `<path class="sch-flow ${solution.status === "short" ? "is-short" : ""}" style="animation-duration:${duration.toFixed(2)}s"
         d="M${LEFT} ${mid - 14} L${LEFT} ${TOP} L${RIGHT} ${TOP} L${RIGHT} ${BOTTOM} L${LEFT} ${BOTTOM} L${LEFT} ${mid + 14}"/>`
    : "";

  const ammeter = `
    <g class="sch-meter">
      <circle cx="${(LEFT + RIGHT) / 2}" cy="${BOTTOM}" r="17"/>
      <text x="${(LEFT + RIGHT) / 2}" y="${BOTTOM + 5}" text-anchor="middle">A</text>
      <text class="sch-value" x="${(LEFT + RIGHT) / 2}" y="${BOTTOM + 36}" text-anchor="middle">${fmtMa(solution.current)}</text>
    </g>`;

  return `
    <svg class="schematic" viewBox="0 0 780 260" role="img" aria-label="Devre şeması: ${fmt(voltage, 1)} V pil ve ${n} eleman, akım ${fmtMa(solution.current)}">
      ${wires}${flow}${battery}${symbols}${ammeter}
    </svg>`;
}

// ---------- Kontroller ----------

function resistorSelect(value, attrs, options = RESISTOR_VALUES) {
  return `<select ${attrs}>${options.map((v) => `<option value="${v}" ${v === value ? "selected" : ""}>${formatOhms(v)}</option>`).join("")}</select>`;
}

function elementCard(el, index, count, result, resistorOptions) {
  const locked = el.locked;
  let control = "";
  if (el.type === "resistor") {
    control = el.fixedValue
      ? `<span class="mono">${formatOhms(el.ohms)}</span>`
      : resistorSelect(el.ohms, `data-field="ohms" data-index="${index}" aria-label="Direnç değeri"`, resistorOptions);
  }
  if (el.type === "parallel") {
    control = [0, 1].map((k) => resistorSelect(el.ohms[k], `data-field="ohms${k}" data-index="${index}" aria-label="Paralel direnç ${k + 1}"`, resistorOptions)).join(`<span class="muted">‖</span>`);
  }
  if (el.type === "led") {
    control = locked
      ? `<span>${(LED_TYPES[el.color] ?? LED_TYPES.red).name}</span>`
      : `<select data-field="color" data-index="${index}" aria-label="LED rengi">${Object.entries(LED_TYPES).map(([k, v]) => `<option value="${k}" ${k === el.color ? "selected" : ""}>${v.name} (${fmt(v.forwardVoltage, 1)} V)</option>`).join("")}</select>`;
  }
  if (el.type === "switch") {
    control = `<button type="button" class="btn btn-small" data-toggle="${index}">${el.closed ? "Kapalı · aç" : "Açık · kapat"}</button>`;
  }
  const readout = result
    ? `<dl class="el-readout">
         <div><dt>Gerilim</dt><dd class="mono">${fmtV(result.voltage)}</dd></div>
         <div><dt>Güç</dt><dd class="mono">${fmtW(result.power)}</dd></div>
         ${result.state ? `<div><dt>Durum</dt><dd class="led-state is-${result.state}">${LED_STATE_LABELS[result.state]}</dd></div>` : ""}
         ${result.branchCurrents ? `<div><dt>Kol akımları</dt><dd class="mono">${result.branchCurrents.map(fmtMa).join(" / ")}</dd></div>` : ""}
       </dl>`
    : "";
  return `
    <li class="el-card ${result?.warning ? "is-warning" : ""}">
      <div class="el-head">
        <span class="el-index mono">${index + 1}</span>
        <strong>${ELEMENT_NAMES[el.type]}</strong>
        ${locked ? `<span class="badge">Sabit</span>` : `
          <span class="el-tools">
            <button type="button" class="icon-btn" data-move="-1" data-index="${index}" aria-label="Sola taşı" ${index === 0 ? "disabled" : ""}>◀</button>
            <button type="button" class="icon-btn" data-move="1" data-index="${index}" aria-label="Sağa taşı" ${index === count - 1 ? "disabled" : ""}>▶</button>
            <button type="button" class="icon-btn" data-remove="${index}" aria-label="Kaldır">✕</button>
          </span>`}
      </div>
      <div class="el-control">${control}</div>
      ${readout}
    </li>`;
}

// ---------- Bileşen ----------

export function createCircuitBoard(container, options) {
  const {
    voltageOptions = null,
    palette = ["resistor", "led", "switch", "parallel"],
    maxElements = 5,
    resistorOptions = RESISTOR_VALUES,
    onChange = () => {},
  } = options;
  let voltage = options.voltage ?? 9;
  let elements = (options.elements ?? []).map((e) => ({ ...e, uid: uid(), ohms: Array.isArray(e.ohms) ? [...e.ohms] : e.ohms }));
  let locked = false;

  const circuit = () => ({ voltage, elements: elements.map(({ uid: _u, locked: _l, fixedValue: _f, ...rest }) => rest) });

  function render() {
    const solution = solveCircuit(circuit());
    const voltageControl = voltageOptions && !locked
      ? `<label class="inline-label">Pil
           <select data-field="voltage">${voltageOptions.map((v) => `<option value="${v}" ${v === voltage ? "selected" : ""}>${fmt(v, v % 1 ? 1 : 0)} V</option>`).join("")}</select>
         </label>`
      : `<span class="inline-label">Pil: <strong class="mono">${fmt(voltage, voltage % 1 ? 1 : 0)} V</strong></span>`;
    const canAdd = !locked && palette.length && elements.length < maxElements;
    const paletteHtml = palette.length && !locked
      ? `<div class="palette">
           <span class="muted">Ekle:</span>
           ${palette.map((type) => `<button type="button" class="btn btn-small" data-add="${type}" ${canAdd ? "" : "disabled"}>+ ${ELEMENT_NAMES[type]}</button>`).join("")}
           <span class="muted palette-count">${elements.length} / ${maxElements}</span>
         </div>`
      : "";
    const warnings = solution.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("");

    container.innerHTML = `
      <div class="circuit-board ${locked ? "is-locked" : ""}">
        <div class="board-toolbar">${voltageControl}${paletteHtml}</div>
        <div class="board-schematic">${drawSchematic(voltage, elements, solution)}</div>
        <div class="board-status status-${solution.status}">
          <div><span class="board-status-label">${STATUS_LABELS[solution.status]}</span></div>
          <dl class="board-metrics">
            <div><dt>Akım (I)</dt><dd class="mono">${fmtMa(solution.current)}</dd></div>
            <div><dt>Toplam direnç (R)</dt><dd class="mono">${formatOhms(Math.round(solution.totalResistance * 10) / 10)}</dd></div>
            <div><dt>Pilden çekilen güç</dt><dd class="mono">${fmtW(voltage * solution.current)}</dd></div>
          </dl>
        </div>
        ${warnings ? `<ul class="board-warnings" role="alert">${warnings}</ul>` : ""}
        ${elements.length
          ? `<ol class="el-list">${elements.map((el, i) => elementCard(el, i, elements.length, solution.elements[i], resistorOptions)).join("")}</ol>`
          : `<p class="muted">Devrede henüz eleman yok. Pili bir direnç olmadan doğrudan kısa devre yapma!</p>`}
      </div>`;
    onChange(circuit(), solution);
    return solution;
  }

  function handleClick(event) {
    if (locked) return;
    const t = event.target.closest("button");
    if (!t) return;
    if (t.dataset.add) {
      elements.push({ ...DEFAULTS[t.dataset.add](), uid: uid() });
    } else if (t.dataset.remove !== undefined) {
      elements.splice(Number(t.dataset.remove), 1);
    } else if (t.dataset.move) {
      const i = Number(t.dataset.index);
      const j = i + Number(t.dataset.move);
      [elements[i], elements[j]] = [elements[j], elements[i]];
    } else if (t.dataset.toggle !== undefined) {
      const el = elements[Number(t.dataset.toggle)];
      el.closed = !el.closed;
    } else {
      return;
    }
    render();
  }

  function handleChange(event) {
    if (locked) return;
    const field = event.target.dataset.field;
    if (!field) return;
    const value = event.target.value;
    if (field === "voltage") voltage = Number(value);
    else {
      const el = elements[Number(event.target.dataset.index)];
      if (field === "ohms") el.ohms = Number(value);
      if (field === "ohms0") el.ohms[0] = Number(value);
      if (field === "ohms1") el.ohms[1] = Number(value);
      if (field === "color") el.color = value;
    }
    render();
  }

  container.addEventListener("click", handleClick);
  container.addEventListener("change", handleChange);
  render();

  return {
    getCircuit: circuit,
    getSolution: () => solveCircuit(circuit()),
    setLocked(value) {
      locked = value;
      render();
    },
    destroy() {
      container.removeEventListener("click", handleClick);
      container.removeEventListener("change", handleChange);
    },
  };
}

export { BATTERY_VOLTAGES };
