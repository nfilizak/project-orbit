/**
 * section-preview.js — Bölüm önizleme ekranı (#/bolum/:id)
 *
 * Henüz geliştirilmemiş bölümler için bilgi ekranı: bölümün ne
 * yapacağını ve hangi aşamada geleceğini gösterir. Her bölüm kendi
 * aşamasında gerçek ekranıyla değiştirilecek (ör. Görevler → Aşama 5).
 *
 * Kilitli bir bölümün adresi elle yazılırsa, oyuncuya hangi görevi
 * tamamlaması gerektiği söylenir.
 */

import { getState } from "../core/game-state.js";
import { hasActiveCareer } from "../core/actions.js";
import { getMissionById } from "../systems/missions.js";
import { getSectionById, isSectionUnlocked } from "../systems/sections.js";
import { navigate } from "../navigation.js";
import { escapeHtml } from "./components/dom.js";
import { ICONS } from "./components/icons.js";

export function createSectionPreviewScreen({ id }) {
  return {
    title: "Bölüm",

    render(container, context) {
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      const state = getState();
      const section = getSectionById(context.data.sections.sections, id);

      if (!section) {
        container.innerHTML = `
          <section class="panel">
            <h1>Bölüm bulunamadı</h1>
            <p class="muted">"${escapeHtml(id)}" adında bir bölüm yok.</p>
            <a class="btn" href="#/panel">${ICONS.arrowLeft} Kontrol paneline dön</a>
          </section>`;
        return;
      }

      document.title = `${section.title} — PROJECT ORBIT`;
      const unlocked = isSectionUnlocked(section, state.missions.completed, state.settings.mode);
      const requirement = section.unlockAfter ? getMissionById(context.data.missions.missions, section.unlockAfter) : null;

      const statusBlock = unlocked
        ? `<p class="preview-status"><span class="status status-warn">Yapım aşamasında</span> Geliştirileceği aşama: <strong>Aşama ${section.phase}</strong></p>`
        : `<p class="preview-status"><span class="status status-fail">Kilitli</span> Bu bölümü açmak için <strong>"${escapeHtml(requirement?.title ?? "")}"</strong> görevini tamamla.</p>`;

      container.innerHTML = `
        <section class="section-preview">
          <a class="btn btn-ghost" href="#/panel">${ICONS.arrowLeft} Kontrol paneli</a>
          <div class="panel preview-panel">
            <div class="preview-head">
              <div class="tile-icon tile-icon-large">${ICONS[section.icon] ?? ""}</div>
              <div>
                <p class="eyebrow" lang="en">${section.codeName}</p>
                <h1>${section.title}</h1>
                <p>${section.description}</p>
              </div>
            </div>
            ${statusBlock}
            <h2 class="section-heading">Planlanan özellikler</h2>
            <ul class="feature-list">
              ${section.features.map((feature) => `<li>${ICONS.check}<span>${feature}</span></li>`).join("")}
            </ul>
          </div>
        </section>`;
    },
  };
}
