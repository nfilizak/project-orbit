/**
 * center-map.js — Araştırma merkezi haritası (SVG çizimi + etkileşim)
 *
 * buildCenterModel() çıktısını kuşbakışı bir kampüs haritası olarak çizer.
 * Binalar fare ile tıklanabilir, klavyeyle (Tab + Enter) seçilebilir.
 *
 * Kullanım:
 *   container.innerHTML = renderCenterMap(model);
 *   const detach = attachMapInteractions(container, {
 *     onActivate: (building) => {...},   // tıklama / Enter
 *     onHover: (building | null) => {...} // fareyle üzerine gelme / odak
 *   });
 */

import { escapeHtml } from "./dom.js";

// ---------- Bina şekilleri ----------
// Her fonksiyon binanın gövdesini çizer. Renkler CSS sınıflarından gelir.

function drawHub({ x, y, w, h }) {
  return `
    <rect class="bld-shape" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>
    <rect class="bld-detail" x="${x + 16}" y="${y + 16}" width="${w - 32}" height="${h * 0.35}" rx="4"/>
    <rect class="bld-window" x="${x + 24}" y="${y + h * 0.62}" width="${w - 48}" height="6" rx="3"/>
    <rect class="bld-window" x="${x + 24}" y="${y + h * 0.74}" width="${w - 48}" height="6" rx="3"/>
    <circle class="bld-detail" cx="${x + w - 18}" cy="${y - 10}" r="12"/>
    <line class="bld-line" x1="${x + w - 18}" y1="${y + 2}" x2="${x + w - 18}" y2="${y - 22}"/>`;
}

function drawLabs({ x, y, w, h }) {
  const moduleWidth = w / 3;
  const heights = [h, h * 0.82, h * 0.92];
  return heights
    .map((moduleHeight, i) => {
      const mx = x + i * moduleWidth;
      const my = y + (h - moduleHeight);
      return `
        <rect class="bld-shape" x="${mx + 2}" y="${my}" width="${moduleWidth - 4}" height="${moduleHeight}" rx="6"/>
        <circle class="bld-window" cx="${mx + moduleWidth / 2}" cy="${my + 24}" r="9"/>
        <rect class="bld-window" x="${mx + 14}" y="${my + moduleHeight - 30}" width="${moduleWidth - 32}" height="8" rx="2"/>`;
    })
    .join("");
}

function drawOffice({ x, y, w, h }) {
  let windows = "";
  const cols = 5;
  const rows = 3;
  const gapX = (w - 32) / cols;
  const gapY = (h - 40) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      windows += `<rect class="bld-window" x="${x + 16 + c * gapX + 4}" y="${y + 18 + r * gapY + 4}" width="${gapX - 10}" height="${gapY - 12}" rx="2"/>`;
    }
  }
  return `<rect class="bld-shape" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>${windows}`;
}

function drawHangar({ x, y, w, h }) {
  const roof = 46;
  return `
    <path class="bld-shape" d="M${x} ${y + h} L${x} ${y + roof} Q${x + w / 2} ${y - roof * 0.6} ${x + w} ${y + roof} L${x + w} ${y + h} Z"/>
    <path class="bld-line" d="M${x + 20} ${y + roof + 4} Q${x + w / 2} ${y - roof * 0.2} ${x + w - 20} ${y + roof + 4}"/>
    <rect class="bld-detail" x="${x + w * 0.22}" y="${y + h * 0.48}" width="${w * 0.56}" height="${h * 0.52}" rx="3"/>
    <line class="bld-line" x1="${x + w / 2}" y1="${y + h * 0.48}" x2="${x + w / 2}" y2="${y + h}"/>`;
}

function drawDome({ x, y, w, h }) {
  const baseTop = y + h * 0.55;
  const r = w * 0.36;
  const cx = x + w / 2;
  return `
    <rect class="bld-shape" x="${x}" y="${baseTop}" width="${w}" height="${y + h - baseTop}" rx="6"/>
    <path class="bld-shape" d="M${cx - r} ${baseTop} A${r} ${r} 0 0 1 ${cx + r} ${baseTop} Z"/>
    <path class="bld-window" d="M${cx - 5} ${baseTop - r + 6} L${cx + 5} ${baseTop - r + 6} L${cx + 7} ${baseTop} L${cx - 7} ${baseTop} Z"/>
    <rect class="bld-window" x="${x + 16}" y="${baseTop + 14}" width="${w - 32}" height="7" rx="3"/>`;
}

const SHAPES = { hub: drawHub, labs: drawLabs, office: drawOffice, hangar: drawHangar, dome: drawDome };

// ---------- Süslemeler ----------

function drawDecoration(decoration) {
  const { type, x, y, label } = decoration;
  if (type === "launchpad") {
    return `
      <g class="map-deco" aria-hidden="true">
        <circle class="deco-pad" cx="${x}" cy="${y}" r="30"/>
        <circle class="deco-pad-inner" cx="${x}" cy="${y}" r="18"/>
        <path class="deco-rocket" d="M${x} ${y - 24} L${x + 6} ${y - 10} L${x + 6} ${y + 12} L${x - 6} ${y + 12} L${x - 6} ${y - 10} Z"/>
        <text class="map-caption" x="${x + 30}" y="${y + 54}" text-anchor="end">${escapeHtml(label)}</text>
      </g>`;
  }
  if (type === "antenna") {
    return `
      <g class="map-deco" aria-hidden="true">
        <line class="bld-line" x1="${x}" y1="${y + 34}" x2="${x}" y2="${y + 8}"/>
        <path class="deco-dish" d="M${x - 22} ${y - 6} Q${x} ${y + 26} ${x + 22} ${y - 6}"/>
        <line class="bld-line" x1="${x}" y1="${y + 8}" x2="${x}" y2="${y - 10}"/>
        <rect class="deco-base" x="${x - 12}" y="${y + 34}" width="24" height="8" rx="2"/>
      </g>`;
  }
  return "";
}

// ---------- Ana çizim ----------

function drawBuilding(building) {
  const draw = SHAPES[building.shape] ?? drawOffice;
  const { x, y, w, h, unlocked, isActive, section } = building;
  const labelY = y + h + 27;
  const statusText = unlocked ? `${section?.title ?? ""}` : `Kilitli · ${section?.title ?? ""}`;
  const ariaLabel = `${building.name}, ${section?.title ?? ""} bölümü, ${unlocked ? "açık" : "kilitli"}${isActive ? ", aktif görev burada" : ""}`;

  const activeMarker = isActive
    ? `<g class="active-marker" aria-hidden="true">
         <rect class="active-tag" x="${x + w / 2 - 62}" y="${y - 46}" width="124" height="28" rx="14"/>
         <text class="active-tag-text" x="${x + w / 2}" y="${y - 27}" text-anchor="middle">Aktif görev</text>
         <rect class="active-ring" x="${x - 8}" y="${y - 8}" width="${w + 16}" height="${h + 16}" rx="14"/>
       </g>`
    : "";

  return `
    <g class="map-building ${unlocked ? "is-unlocked" : "is-locked"} ${isActive ? "is-active" : ""}"
       data-building="${building.id}" tabindex="0" role="button" aria-label="${escapeHtml(ariaLabel)}">
      ${activeMarker}
      <rect class="bld-hitbox" x="${x - 10}" y="${y - 12}" width="${w + 20}" height="${h + 62}" rx="12"/>
      ${draw(building)}
      <text class="map-label" x="${x + w / 2}" y="${labelY}" text-anchor="middle">${escapeHtml(building.name)}</text>
      <text class="map-sublabel" x="${x + w / 2}" y="${labelY + 21}" text-anchor="middle">${escapeHtml(statusText)}</text>
    </g>`;
}

/** Harita modelinden SVG metni üretir. */
export function renderCenterMap(model, { title = "Araştırma merkezi haritası" } = {}) {
  const { width, height } = model.viewBox;
  const hub = model.buildings.find((b) => b.shape === "hub") ?? model.buildings[0];
  const pad = model.decorations.find((d) => d.type === "launchpad");

  // Yollar: merkez binadan diğer binalara ve fırlatma rampasına
  const roadTargets = model.buildings.filter((b) => b !== hub).map((b) => b.center);
  if (pad) roadTargets.push({ x: pad.x, y: pad.y });
  const roads = roadTargets
    .map((t) => `<path class="map-road" d="M${hub.center.x} ${hub.center.y} L${t.x} ${hub.center.y} L${t.x} ${t.y}"/>`)
    .join("");

  return `
    <svg class="center-map-svg" viewBox="0 0 ${width} ${height}" role="group" aria-label="${escapeHtml(title)}">
      <defs>
        <pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" class="map-grid-line"/>
        </pattern>
      </defs>
      <rect class="map-ground" x="0" y="0" width="${width}" height="${height}" rx="12"/>
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#map-grid)" rx="12"/>
      <rect class="map-fence" x="20" y="20" width="${width - 40}" height="${height - 40}" rx="18"/>
      ${roads}
      ${model.decorations.map(drawDecoration).join("")}
      ${model.buildings.map(drawBuilding).join("")}
    </svg>`;
}

/**
 * Haritaya fare ve klavye olaylarını bağlar.
 * @returns {() => void}  olayları kaldıran fonksiyon
 */
export function attachMapInteractions(root, model, { onActivate, onHover } = {}) {
  const findBuilding = (target) => {
    const id = target.closest?.("[data-building]")?.dataset.building;
    return id ? model.buildings.find((b) => b.id === id) : null;
  };

  const handleClick = (event) => {
    const building = findBuilding(event.target);
    if (building) onActivate?.(building);
  };
  const handleKey = (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const building = findBuilding(event.target);
    if (building) {
      event.preventDefault();
      onActivate?.(building);
    }
  };
  const handleOver = (event) => onHover?.(findBuilding(event.target));
  const handleLeave = () => onHover?.(null);

  root.addEventListener("click", handleClick);
  root.addEventListener("keydown", handleKey);
  root.addEventListener("mouseover", handleOver);
  root.addEventListener("focusin", handleOver);
  root.addEventListener("mouseleave", handleLeave);

  return () => {
    root.removeEventListener("click", handleClick);
    root.removeEventListener("keydown", handleKey);
    root.removeEventListener("mouseover", handleOver);
    root.removeEventListener("focusin", handleOver);
    root.removeEventListener("mouseleave", handleLeave);
  };
}
