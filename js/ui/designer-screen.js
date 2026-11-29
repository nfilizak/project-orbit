/**
 * designer-screen.js — Tasarım ve Mühendislik Binası (#/bolum/engineering)
 *
 * Serbest CubeSat tasarımı: açık teknolojilerdeki tüm parçalar kullanılabilir.
 * Kurallar "önerilen" niteliğindedir (kütle 1U başına 1,33 kg, kütle merkezi
 * sapması en fazla 2 cm). Tasarımlar hangara kaydedilip tekrar açılabilir.
 */

import { bus } from "../core/event-bus.js";
import { getState } from "../core/game-state.js";
import { hasActiveCareer, saveSpacecraft, deleteSpacecraft, validateDesignName, HANGAR_LIMIT } from "../core/actions.js";
import { getSectionById, isSectionUnlocked } from "../systems/sections.js";
import { createEmptyDesign } from "../systems/spacecraft.js";
import { navigate } from "../navigation.js";
import { createSpacecraftDesigner } from "./components/spacecraft-designer.js";
import { lockedSectionHtml } from "./labs-overview.js";
import { showToast } from "./components/toast.js";
import { escapeHtml, formatNumber, formatShortDate } from "./components/dom.js";
import { ICONS } from "./components/icons.js";

/** Serbest modda önerilen kurallar (gövde boyutuna göre) */
export function freeDesignRules(design, catalog) {
  const body = catalog.find((c) => c.id === design.bodyId);
  const units = body?.unitsU ?? 1;
  return {
    maxMassKg: 1.33 * units,
    maxComOffsetCm: 2,
    required: [
      { category: "electronics", label: "Uçuş bilgisayarı var" },
      { category: "power", label: "Enerji sistemi var" },
    ],
  };
}

// Ekrandan çıkıp dönünce tasarım kaybolmasın (oturum boyunca)
let workingDesign = null;
let workingName = "";

function hangarList(state) {
  const list = state.hangar.spacecraft;
  if (!list.length) return `<p class="muted">Hangar boş. Bir tasarımı adlandırıp kaydedebilirsin.</p>`;
  return `
    <ul class="hangar-list">
      ${list.map((s) => `
        <li class="hangar-item">
          <div>
            <div class="hangar-name">${escapeHtml(s.name)}</div>
            <div class="muted mono hangar-meta">${s.unitsU}U · ${s.massKg.toFixed(3).replace(".", ",")} kg · ${formatNumber(s.cost)} kr · ${formatShortDate(s.savedAt)}</div>
          </div>
          <span class="el-tools">
            <button type="button" class="btn btn-small" data-load="${s.id}">Aç</button>
            <button type="button" class="icon-btn" data-delete="${s.id}" aria-label="${escapeHtml(s.name)} tasarımını sil">✕</button>
          </span>
        </li>`).join("")}
    </ul>`;
}

export function createDesignerScreen() {
  let root = null;
  let designer = null;
  let unsubscribe = null;
  let context = null;

  function drawHangar() {
    const state = getState();
    const box = root.querySelector("#hangar-box");
    if (box) box.innerHTML = hangarList(state);
    const count = root.querySelector("#hangar-count");
    if (count) count.textContent = `${state.hangar.spacecraft.length} / ${HANGAR_LIMIT}`;
  }

  function handleClick(event) {
    const b = event.target.closest("button");
    if (!b) return;
    const state = getState();
    if (b.dataset.load) {
      const record = state.hangar.spacecraft.find((s) => s.id === b.dataset.load);
      if (record) {
        designer.setDesign(record.design);
        root.querySelector("#design-name").value = record.name;
        workingName = record.name;
        showToast({ title: `"${record.name}" açıldı`, kind: "info", icon: "hangar" });
      }
    }
    if (b.dataset.delete) deleteSpacecraft(b.dataset.delete);
    if (b.dataset.action === "new-design") {
      designer.setDesign(createEmptyDesign());
      root.querySelector("#design-name").value = "";
      workingName = "";
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    const input = root.querySelector("#design-name");
    const errorBox = root.querySelector("#save-error");
    const error = validateDesignName(input.value);
    if (error) {
      errorBox.textContent = error;
      input.focus();
      return;
    }
    try {
      const record = saveSpacecraft(input.value, designer.getDesign(), designer.getSummary());
      workingName = record.name;
      errorBox.textContent = "";
      showToast({ title: `"${record.name}" hangara kaydedildi`, body: "Tasarımı istediğin zaman buradan açabilirsin.", kind: "info", icon: "hangar" });
    } catch (e) {
      errorBox.textContent = e.message;
    }
  }

  return {
    title: "Tasarım ve Mühendislik",

    render(container, appContext) {
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      root = container;
      context = appContext;
      const state = getState();
      const section = getSectionById(context.data.sections.sections, "engineering");
      if (!isSectionUnlocked(section, state.missions.completed, state.settings.mode)) {
        container.innerHTML = lockedSectionHtml(section, context.data);
        return;
      }
      const catalog = context.data.components.components;

      container.innerHTML = `
        <section class="designer-screen">
          <header class="dashboard-header">
            <div>
              <p class="eyebrow">Tasarım ve Mühendislik Binası</p>
              <h1>Uzay aracı tasarımı</h1>
            </div>
            <button class="btn btn-ghost" data-action="new-design">Yeni boş tasarım</button>
          </header>
          <p class="muted labs-intro">Serbest tasarım: açtığın teknolojilerdeki tüm parçaları kullanabilirsin. Kontroller önerilen kurallardır; görevlerde kurallar görev brifinginde verilir.</p>
          <article class="panel"><div id="designer"></div></article>
          <article class="panel">
            <div class="panel-title"><span>Hangar</span><span class="mono" id="hangar-count"></span></div>
            <form class="save-form" novalidate>
              <label for="design-name">Tasarım adı</label>
              <div class="save-row">
                <input id="design-name" type="text" maxlength="30" autocomplete="off" placeholder="Ör. Gözlemci-1" value="${escapeHtml(workingName)}">
                <button type="submit" class="btn btn-primary">${ICONS.hangar} Hangara kaydet</button>
              </div>
              <p class="form-error" id="save-error" role="alert"></p>
            </form>
            <div id="hangar-box"></div>
          </article>
          <p class="edu-note">Eğitim modeli: iç parçalar raylar üzerinde alttan üste dizilir; kütle merkezi yalnızca dikey eksende hesaplanır. Kütle sınırı oyun kuralıdır.</p>
        </section>`;

      designer = createSpacecraftDesigner(container.querySelector("#designer"), {
        catalog,
        categories: context.data.components.categories,
        unlockedTechs: state.settings.mode === "sandbox" ? null : state.research.unlocked,
        design: workingDesign ?? createEmptyDesign(),
        constraints: (design) => freeDesignRules(design, catalog),
        onChange: (design) => (workingDesign = design),
      });

      drawHangar();
      container.addEventListener("click", handleClick);
      container.addEventListener("submit", handleSubmit);
      container.querySelector("#design-name").addEventListener("input", (e) => {
        workingName = e.target.value;
        root.querySelector("#save-error").textContent = "";
      });
      unsubscribe = bus.on("state:changed", drawHangar);
    },

    destroy() {
      designer?.destroy();
      unsubscribe?.();
      root?.removeEventListener("click", handleClick);
      root?.removeEventListener("submit", handleSubmit);
    },
  };
}
