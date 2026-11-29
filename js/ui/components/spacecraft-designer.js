/**
 * spacecraft-designer.js — CubeSat tasarım bileşeni
 *
 * Solda parça kataloğu, ortada uydunun yan görünüm çizimi ve iç yığın
 * listesi, sağda ölçümler (kütle, kütle merkezi, hacim, enerji, maliyet)
 * ve kural kontrolleri.
 *
 *   const designer = createSpacecraftDesigner(container, {
 *     catalog,                 // components.json → components
 *     categories,              // components.json → categories (Türkçe adlar)
 *     unlockedTechs,           // açık teknolojiler (null = hepsi açık)
 *     allowedParts,            // görevde kullanılabilecek parçalar (null = hepsi)
 *     bodyLocked,              // true → gövde değiştirilemez
 *     design,                  // başlangıç tasarımı
 *     constraints,             // checkDesign() kuralları; nesne ya da (design) => nesne
 *     onChange(design, summary, checks)
 *   });
 *   designer.getDesign(); designer.getSummary(); designer.setLocked(true); designer.destroy();
 *
 * Çizim 2D'dir; tasarım verisi 3D çiziciye de aynen verilebilir.
 */

import { indexCatalog } from "../../systems/engineering.js";
import {
  createEmptyDesign, listForMount, mountLimit, summarizeDesign, checkDesign,
} from "../../systems/spacecraft.js";
import { escapeHtml, formatNumber } from "./dom.js";
import { ICONS } from "./icons.js";

const CATEGORY_COLORS = {
  structure: "#5b6578",
  electronics: "#3d8bfd",
  power: "#3fb68b",
  sensor: "#b07cff",
  payload: "#e0a83a",
  communication: "#4dd0e1",
  propulsion: "#e05555",
  thermal: "#c9a227",
};
const fmt = (n, d = 2) => n.toFixed(d).replace(".", ",");
const clone = (d) => JSON.parse(JSON.stringify(d));

// ---------- Çizim ----------

function drawCraft(summary, constraints) {
  const { layout } = summary;
  const W = 480;
  const H = 400;
  if (!layout.body) {
    return `<svg class="craft-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gövde seçilmedi"><text class="craft-empty" x="${W / 2}" y="${H / 2}" text-anchor="middle">Önce bir gövde seç</text></svg>`;
  }
  const heightCm = layout.height;
  const scale = Math.min(20, 330 / heightCm); // px / cm
  const bodyW = 10 * scale;
  const bodyH = heightCm * scale;
  const x0 = (W - bodyW) / 2;
  const y0 = (H - bodyH) / 2;
  const yOf = (cm) => y0 + bodyH - cm * scale; // cm (alttan) → px

  const wings = layout.placed.filter((p) => p.list === "wings");
  const faces = layout.placed.filter((p) => p.list === "faces");
  const wrap = layout.placed.some((p) => p.list === "wrap");

  let svg = "";
  // Açılır kanatlar: gövdenin iki yanında uzun paneller
  wings.forEach((_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const wx = side < 0 ? x0 - 10 - 120 : x0 + bodyW + 10;
    svg += `<line class="craft-hinge" x1="${side < 0 ? x0 : x0 + bodyW}" y1="${y0 + bodyH / 2}" x2="${side < 0 ? wx + 120 : wx}" y2="${y0 + bodyH / 2}"/>`;
    svg += `<rect class="craft-wing" x="${wx}" y="${y0 + bodyH / 2 - 26}" width="120" height="52" rx="2"/>`;
    for (let k = 1; k < 4; k++) svg += `<line class="craft-cell" x1="${wx + k * 30}" y1="${y0 + bodyH / 2 - 26}" x2="${wx + k * 30}" y2="${y0 + bodyH / 2 + 26}"/>`;
  });
  // Gövde
  svg += `<rect class="craft-body ${wrap ? "is-wrapped" : ""}" x="${x0}" y="${y0}" width="${bodyW}" height="${bodyH}" rx="3"/>`;
  // Raylar
  svg += `<rect class="craft-rail" x="${x0}" y="${y0}" width="6" height="${bodyH}"/><rect class="craft-rail" x="${x0 + bodyW - 6}" y="${y0}" width="6" height="${bodyH}"/>`;
  // Kütle merkezi tolerans bandı
  const tol = constraints?.maxComOffsetCm;
  if (tol) {
    const top = yOf(heightCm / 2 + tol);
    svg += `<rect class="craft-tol" x="${x0 + 6}" y="${top}" width="${bodyW - 12}" height="${tol * 2 * scale}"/>`;
  }
  // İç yığın
  layout.placed.filter((p) => p.list === "stack").forEach((p) => {
    const color = CATEGORY_COLORS[p.component.category] ?? "#6b778a";
    const ry = yOf(p.y1);
    const rh = (p.y1 - p.y0) * scale;
    svg += `<rect class="craft-board" x="${x0 + 9}" y="${ry + 1}" width="${bodyW - 18}" height="${Math.max(rh - 2, 2)}" rx="2" fill="${color}"/>`;
    if (rh >= 15) svg += `<text class="craft-board-label" x="${W / 2}" y="${ry + rh / 2 + 4}" text-anchor="middle">${escapeHtml(p.component.name)}</text>`;
  });
  // Taşma göstergesi
  if (summary.stackHeightCm > heightCm) {
    svg += `<rect class="craft-overflow" x="${x0 - 4}" y="${yOf(summary.stackHeightCm)}" width="${bodyW + 8}" height="${(summary.stackHeightCm - heightCm) * scale}"/>`;
  }
  // Yüzey panelleri (yan görünümde iki kenar)
  if (faces.length) {
    svg += `<rect class="craft-face" x="${x0 - 7}" y="${y0 + 4}" width="5" height="${bodyH - 8}"/>`;
    if (faces.length > 1) svg += `<rect class="craft-face" x="${x0 + bodyW + 2}" y="${y0 + 4}" width="5" height="${bodyH - 8}"/>`;
  }
  // Geometrik merkez ve kütle merkezi
  const gy = yOf(heightCm / 2);
  svg += `<line class="craft-center" x1="${x0 - 18}" y1="${gy}" x2="${x0 + bodyW + 18}" y2="${gy}"/>`;
  if (summary.totalMassKg > 0) {
    const cy = yOf(summary.comYcm);
    const ok = !tol || Math.abs(summary.comOffsetCm) <= tol;
    svg += `<g class="craft-com ${ok ? "is-ok" : "is-bad"}">
      <circle cx="${W / 2}" cy="${cy}" r="9"/>
      <path d="M${W / 2} ${cy - 9} A9 9 0 0 1 ${W / 2 + 9} ${cy} L${W / 2} ${cy} Z M${W / 2} ${cy + 9} A9 9 0 0 1 ${W / 2 - 9} ${cy} L${W / 2} ${cy} Z" class="craft-com-fill"/>
    </g>`;
  }
  svg += `<text class="craft-note" x="${W / 2}" y="${H - 6}" text-anchor="middle">${layout.body.unitsU}U · ${heightCm} cm · yan görünüm</text>`;
  // Açıklama: kütle merkezi, geometrik merkez, izin verilen bölge
  const ly = 16;
  svg += `<g class="craft-legend">
    <circle cx="16" cy="${ly}" r="6" class="legend-com"/><text class="craft-note" x="28" y="${ly + 4}">kütle merkezi</text>
    <line class="craft-center" x1="118" y1="${ly}" x2="140" y2="${ly}"/><text class="craft-note" x="146" y="${ly + 4}">geometrik merkez</text>
    ${tol ? `<rect class="craft-tol" x="262" y="${ly - 6}" width="18" height="12"/><text class="craft-note" x="286" y="${ly + 4}">izin verilen bölge (±${String(tol).replace(".", ",")} cm)</text>` : ""}
  </g>`;
  return `<svg class="craft-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Uydu yan görünümü: kütle merkezi sapması ${fmt(summary.comOffsetCm)} cm">${svg}</svg>`;
}

// ---------- Bileşen ----------

export function createSpacecraftDesigner(container, options) {
  const {
    catalog,
    categories = {},
    unlockedTechs = null,
    allowedParts = null,
    bodyLocked = false,
    constraints = {},
    onChange = () => {},
  } = options;
  const rulesFor = typeof constraints === "function" ? constraints : () => constraints;
  const catalogIndex = indexCatalog(catalog);
  let design = clone(options.design ?? createEmptyDesign());
  let locked = false;

  function availability(component) {
    if (unlockedTechs && component.unlockedBy && !unlockedTechs.includes(component.unlockedBy)) return { ok: false, reason: "tech" };
    if (allowedParts && !allowedParts.includes(component.id)) return { ok: false, reason: "mission" };
    return { ok: true };
  }

  function paletteHtml(summary) {
    const groups = {};
    for (const c of catalog) (groups[c.category] ??= []).push(c);
    return Object.entries(groups).map(([cat, items]) => {
      const rows = items.map((c) => {
        const av = availability(c);
        const isBody = c.mount === "body";
        const list = listForMount(c.mount);
        const used = list ? design[list].filter((id) => id === c.id).length : 0;
        const full = list ? design[list].length >= mountLimit(c.mount) : false;
        const selected = isBody && design.bodyId === c.id;
        let action;
        if (!av.ok) {
          action = `<span class="part-lock" title="${av.reason === "tech" ? "Araştırma ile açılır" : "Bu görevde kullanılamaz"}">${ICONS.lock}</span>`;
        } else if (isBody) {
          action = selected ? `<span class="badge badge-ok">Seçili</span>` : `<button type="button" class="btn btn-small" data-body="${c.id}" ${bodyLocked || locked ? "disabled" : ""}>Seç</button>`;
        } else {
          action = `<button type="button" class="btn btn-small" data-add="${c.id}" ${full || locked ? "disabled" : ""}>Ekle</button>`;
        }
        const specs = [
          `${fmt(c.massKg, 3)} kg`,
          `${c.cost} kr`,
          c.heightCm ? `${fmt(c.heightCm, 1)} cm` : null,
          c.powerGenerationW ? `+${fmt(c.powerGenerationW, 1)} W` : null,
          c.powerConsumptionW ? `−${fmt(c.powerConsumptionW, 2)} W` : null,
          c.capacityWh ? `${c.capacityWh} Wh` : null,
        ].filter(Boolean).join(" · ");
        return `
          <li class="part ${av.ok ? "" : "is-locked"} ${selected ? "is-selected" : ""}" title="${escapeHtml(c.description ?? "")}">
            <span class="part-swatch" style="background:${CATEGORY_COLORS[c.category] ?? "#6b778a"}"></span>
            <div class="part-info">
              <div class="part-name">${escapeHtml(c.name)}${used ? ` <span class="muted">×${used}</span>` : ""}</div>
              <div class="part-specs mono">${specs}</div>
            </div>
            ${action}
          </li>`;
      }).join("");
      return `<div class="part-group"><h4>${escapeHtml(categories[cat] ?? cat)}</h4><ul>${rows}</ul></div>`;
    }).join("");
  }

  function stackHtml(summary) {
    const stack = summary.layout.placed.filter((p) => p.list === "stack");
    const rows = stack.slice().reverse().map((p) => {
      const i = p.index;
      return `
        <li class="stack-item">
          <span class="part-swatch" style="background:${CATEGORY_COLORS[p.component.category] ?? "#6b778a"}"></span>
          <span class="stack-name">${escapeHtml(p.component.name)}</span>
          <span class="mono muted stack-pos">${fmt(p.y0, 1)}–${fmt(p.y1, 1)} cm</span>
          ${locked ? "" : `
          <span class="el-tools">
            <button type="button" class="icon-btn" data-up="${i}" aria-label="Yukarı taşı" ${i === stack.length - 1 ? "disabled" : ""}>▲</button>
            <button type="button" class="icon-btn" data-down="${i}" aria-label="Aşağı taşı" ${i === 0 ? "disabled" : ""}>▼</button>
            <button type="button" class="icon-btn" data-remove="stack:${i}" aria-label="Kaldır">✕</button>
          </span>`}
        </li>`;
    }).join("");
    const outside = ["faces", "wings", "wrap"].flatMap((list) => design[list].map((id, i) => ({ id, i, list })));
    const outsideRows = outside.map(({ id, i, list }) => `
      <li class="stack-item">
        <span class="part-swatch" style="background:${CATEGORY_COLORS[catalogIndex.get(id)?.category] ?? "#6b778a"}"></span>
        <span class="stack-name">${escapeHtml(catalogIndex.get(id)?.name ?? id)}</span>
        <span class="muted stack-pos">${{ faces: "yüzey", wings: "kanat", wrap: "kaplama" }[list]}</span>
        ${locked ? "" : `<span class="el-tools"><button type="button" class="icon-btn" data-remove="${list}:${i}" aria-label="Kaldır">✕</button></span>`}
      </li>`).join("");
    return `
      <h4 class="stack-title">İç yığın <span class="muted">(üstten alta)</span></h4>
      ${rows ? `<ol class="stack-list">${rows}</ol>` : `<p class="muted">İç yığın boş. Katalogdan parça ekle.</p>`}
      ${outsideRows ? `<h4 class="stack-title">Dış parçalar</h4><ul class="stack-list">${outsideRows}</ul>` : ""}`;
  }

  function metricsHtml(summary, checks, rules) {
    const maxMass = rules.maxMassKg;
    const massRatio = maxMass ? summary.totalMassKg / maxMass : 0;
    const bar = (ratio, bad) => `<div class="bar bar-thin ${bad ? "is-bad" : ""}"><div class="bar-fill" style="width:${Math.min(100, Math.round(ratio * 100))}%"></div></div>`;
    const checkRows = checks.map((c) => `
      <li class="check-row ${c.ok ? "is-ok" : "is-bad"}">
        <span class="check-icon">${c.ok ? ICONS.check : "✕"}</span>
        <span class="check-label">${escapeHtml(c.label)}</span>
        <span class="check-detail mono">${escapeHtml(c.detail)}</span>
      </li>`).join("");
    return `
      <dl class="craft-metrics">
        <div><dt>Toplam kütle</dt><dd class="mono">${fmt(summary.totalMassKg, 3)} kg${maxMass ? ` / ${fmt(maxMass)}` : ""}</dd>${maxMass ? bar(massRatio, massRatio > 1) : ""}</div>
        <div><dt>Kütle merkezi sapması</dt><dd class="mono">${summary.comOffsetCm >= 0 ? "+" : "−"}${fmt(Math.abs(summary.comOffsetCm))} cm</dd></div>
        <div><dt>İç hacim kullanımı</dt><dd class="mono">${fmt(summary.stackHeightCm, 1)} / ${fmt(summary.internalHeightCm, 0)} cm</dd>${bar(summary.volumeRatio, summary.volumeRatio > 1)}</div>
        <div><dt>Enerji (güneşte)</dt><dd class="mono">+${fmt(summary.powerGenerationW, 1)} W / −${fmt(summary.powerConsumptionW, 2)} W</dd></div>
        <div><dt>Batarya kapasitesi</dt><dd class="mono">${summary.batteryWh} Wh</dd></div>
        <div><dt>Maliyet</dt><dd class="mono">${formatNumber(summary.totalCost)} kredi${rules.budget ? ` / ${formatNumber(rules.budget)}` : ""}</dd>${rules.budget ? bar(summary.totalCost / rules.budget, summary.totalCost > rules.budget) : ""}</div>
      </dl>
      <h4 class="stack-title">Kontroller</h4>
      <ul class="check-rows">${checkRows}</ul>`;
  }

  function render() {
    const summary = summarizeDesign(design, catalogIndex);
    const rules = rulesFor(design);
    const checks = checkDesign(summary, rules);
    container.innerHTML = `
      <div class="designer ${locked ? "is-locked" : ""}">
        <section class="designer-palette" aria-label="Parça kataloğu">${paletteHtml(summary)}</section>
        <section class="designer-stage">
          ${drawCraft(summary, rules)}
          <div class="designer-stack">${stackHtml(summary)}</div>
        </section>
        <section class="designer-metrics" aria-live="polite">${metricsHtml(summary, checks, rules)}</section>
      </div>`;
    onChange(clone(design), summary, checks);
  }

  function handleClick(event) {
    if (locked) return;
    const b = event.target.closest("button");
    if (!b) return;
    if (b.dataset.body) {
      design.bodyId = b.dataset.body;
    } else if (b.dataset.add) {
      const c = catalogIndex.get(b.dataset.add);
      const list = listForMount(c.mount);
      if (!list || design[list].length >= mountLimit(c.mount)) return;
      design[list].push(c.id);
    } else if (b.dataset.remove) {
      const [list, i] = b.dataset.remove.split(":");
      design[list].splice(Number(i), 1);
    } else if (b.dataset.up !== undefined) {
      const i = Number(b.dataset.up);
      [design.stack[i], design.stack[i + 1]] = [design.stack[i + 1], design.stack[i]];
    } else if (b.dataset.down !== undefined) {
      const i = Number(b.dataset.down);
      [design.stack[i], design.stack[i - 1]] = [design.stack[i - 1], design.stack[i]];
    } else {
      return;
    }
    render();
  }

  container.addEventListener("click", handleClick);
  render();

  return {
    getDesign: () => clone(design),
    getSummary: () => summarizeDesign(design, catalogIndex),
    getChecks: () => checkDesign(summarizeDesign(design, catalogIndex), rulesFor(design)),
    getRules: () => rulesFor(design),
    setDesign(next) {
      design = clone(next);
      render();
    },
    setLocked(value) {
      locked = value;
      render();
    },
    destroy() {
      container.removeEventListener("click", handleClick);
    },
  };
}
