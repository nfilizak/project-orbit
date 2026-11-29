/**
 * labs-overview.js — Laboratuvar Kompleksi (#/bolum/laboratories)
 *
 * Beş laboratuvarın listesi (data/labs.json). Hazır olanlar açılır,
 * diğerleri geleceği aşamayla gösterilir.
 */

import { getState } from "../core/game-state.js";
import { hasActiveCareer } from "../core/actions.js";
import { getSectionById, isSectionUnlocked } from "../systems/sections.js";
import { getMissionById } from "../systems/missions.js";
import { navigate } from "../navigation.js";
import { escapeHtml } from "./components/dom.js";
import { ICONS } from "./components/icons.js";

/** Kilitli bölüme doğrudan gelinirse gösterilen ekran (diğer bölüm ekranları da kullanır). */
export function lockedSectionHtml(section, data) {
  const req = getMissionById(data.missions.missions, section.unlockAfter);
  return `
    <section class="section-preview">
      <a class="btn btn-ghost" href="#/panel">${ICONS.arrowLeft} Kontrol paneli</a>
      <div class="panel preview-panel">
        <h1>${escapeHtml(section.title)}</h1>
        <p class="preview-status"><span class="status status-fail">Kilitli</span> Bu bölümü açmak için <strong>"${escapeHtml(req?.title ?? "")}"</strong> görevini tamamla.</p>
      </div>
    </section>`;
}

export function createLabsOverviewScreen() {
  return {
    title: "Laboratuvarlar",

    render(container, context) {
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      const state = getState();
      const section = getSectionById(context.data.sections.sections, "laboratories");
      if (!isSectionUnlocked(section, state.missions.completed, state.settings.mode)) {
        container.innerHTML = lockedSectionHtml(section, context.data);
        return;
      }

      const cards = context.data.labs.labs.map((lab) => {
        const open = Boolean(lab.route);
        return `
          <li class="lab-card ${open ? "" : "is-planned"}">
            <div class="tile-icon">${ICONS[lab.icon] ?? ""}</div>
            <div class="lab-body">
              <h3>${escapeHtml(lab.title)}</h3>
              <p>${escapeHtml(lab.description)}</p>
              <ul class="chip-list">${lab.topics.map((t) => `<li class="chip">${escapeHtml(t)}</li>`).join("")}</ul>
              ${open
                ? `<a class="btn btn-primary" href="${lab.route}">Laboratuvara gir ${ICONS.arrowRight}</a>`
                : `<span class="tile-phase">Aşama ${lab.phase} · hazırlanıyor</span>`}
            </div>
          </li>`;
      }).join("");

      container.innerHTML = `
        <section class="labs-screen">
          <header class="dashboard-header">
            <div>
              <p class="eyebrow">Laboratuvar Kompleksi</p>
              <h1>Laboratuvarlar</h1>
            </div>
            <a class="btn btn-ghost" href="#/merkez">${ICONS.map} Merkez haritası</a>
          </header>
          <p class="muted labs-intro">Laboratuvarlarda puan yok: istediğin kadar dene, yanıl, ölç. Görevlerde burada öğrendiklerini kullanacaksın.</p>
          <ul class="lab-grid">${cards}</ul>
        </section>`;
    },
  };
}
