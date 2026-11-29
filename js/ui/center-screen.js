/**
 * center-screen.js — Araştırma merkezi haritası, tam ekran (#/merkez)
 *
 * Büyük harita + yan bilgi paneli. Bir binaya tıklayınca (veya Tab ile
 * gelip Enter'a basınca) bina seçilir ve yan panelde ayrıntıları görünür:
 * bölümün ne işe yaradığı, açık mı kilitli mi, aktif görev orada mı.
 * "Bölüme git" butonu ilgili bölüm ekranını açar.
 */

import { bus } from "../core/event-bus.js";
import { getState } from "../core/game-state.js";
import { hasActiveCareer } from "../core/actions.js";
import { buildCenterModel } from "../systems/center.js";
import { navigate } from "../navigation.js";
import { renderCenterMap, attachMapInteractions } from "./components/center-map.js";
import { escapeHtml } from "./components/dom.js";
import { ICONS } from "./components/icons.js";

function detailPanel(building, model) {
  if (!building) {
    return `<p class="muted">Ayrıntıları görmek için haritada bir binaya tıkla.</p>`;
  }
  const { section, unlocked, isActive, requirementTitle } = building;
  const status = unlocked
    ? `<span class="status status-ok">Açık</span>`
    : `<span class="status status-fail">Kilitli</span>`;
  const activeNote =
    isActive && model.activeMission
      ? `<p class="detail-active">${ICONS.missions}<span>Aktif görev burada: <strong>${escapeHtml(model.activeMission.title)}</strong></span></p>`
      : "";
  const lockNote = unlocked
    ? ""
    : `<p class="detail-lock">${ICONS.lock}<span>Açmak için <strong>"${escapeHtml(requirementTitle ?? "")}"</strong> görevini tamamla.</span></p>`;

  return `
    <div class="detail-head">
      <div class="tile-icon">${ICONS[section.icon] ?? ""}</div>
      <div>
        <p class="eyebrow">${escapeHtml(section.title)} · <span lang="en">${escapeHtml(section.codeName)}</span></p>
        <h2>${escapeHtml(building.name)}</h2>
      </div>
    </div>
    <p>${status}</p>
    <p>${escapeHtml(section.description)}</p>
    ${activeNote}
    ${lockNote}
    <h3 class="section-heading">Bu binada</h3>
    <ul class="feature-list">
      ${section.features.map((f) => `<li>${ICONS.check}<span>${escapeHtml(f)}</span></li>`).join("")}
    </ul>
    <button class="btn btn-primary" data-action="enter" ${unlocked ? "" : "disabled"}>
      ${unlocked ? `Binaya gir ${ICONS.arrowRight}` : "Kilitli"}
    </button>`;
}

export function createCenterScreen() {
  let root = null;
  let context = null;
  let model = null;
  let selectedId = null;
  let detachMap = null;
  let unsubscribe = null;

  function selectBuilding(building) {
    selectedId = building?.id ?? null;
    root.querySelectorAll(".map-building").forEach((el) => {
      el.classList.toggle("is-selected", el.dataset.building === selectedId);
    });
    root.querySelector("#map-detail").innerHTML = detailPanel(building, model);
  }

  function draw() {
    model = buildCenterModel(context.data, getState());
    const legendActive = model.activeMission
      ? `Aktif görev: <strong>${escapeHtml(model.activeMission.title)}</strong>`
      : "Kampanya tamamlandı";

    root.innerHTML = `
      <section class="center-screen">
        <header class="dashboard-header">
          <div>
            <p class="eyebrow">Uluslararası Uzay Araştırma Merkezi</p>
            <h1>Merkez haritası</h1>
          </div>
          <a class="btn btn-ghost" href="#/panel">${ICONS.arrowLeft} Kontrol paneli</a>
        </header>
        <div class="center-layout">
          <div class="panel map-panel">
            <div class="center-map" id="center-map">${renderCenterMap(model)}</div>
            <div class="map-legend">
              <span><i class="legend-swatch legend-open"></i>Açık bina</span>
              <span><i class="legend-swatch legend-locked"></i>Kilitli bina</span>
              <span><i class="legend-swatch legend-active"></i>${legendActive}</span>
            </div>
          </div>
          <aside class="panel map-detail" id="map-detail" aria-live="polite"></aside>
        </div>
      </section>`;

    detachMap?.();
    detachMap = attachMapInteractions(root.querySelector("#center-map"), model, {
      onActivate: selectBuilding,
    });

    // Varsayılan seçim: önceki seçim, yoksa aktif görevin binası
    const initial =
      model.buildings.find((b) => b.id === selectedId) ??
      model.buildings.find((b) => b.isActive) ??
      null;
    selectBuilding(initial);
  }

  function handleClick(event) {
    if (!event.target.closest('[data-action="enter"]')) return;
    const building = model.buildings.find((b) => b.id === selectedId);
    if (building?.unlocked) navigate(`/bolum/${building.sectionId}`);
  }

  return {
    title: "Merkez Haritası",

    render(container, appContext) {
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      root = container;
      context = appContext;
      draw();
      container.addEventListener("click", handleClick);
      unsubscribe = bus.on("state:changed", draw);
    },

    destroy() {
      detachMap?.();
      unsubscribe?.();
      root?.removeEventListener("click", handleClick);
    },
  };
}
