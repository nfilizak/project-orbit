/**
 * electronics-lab.js — Serbest elektronik laboratuvarı (#/lab/elektronik)
 *
 * Puan yok, hedef yok: oyuncu istediği devreyi kurar ve ölçer.
 * Yanında formül kartları ve "deney fikirleri" var.
 */

import { getState } from "../core/game-state.js";
import { hasActiveCareer } from "../core/actions.js";
import { getSectionById, isSectionUnlocked } from "../systems/sections.js";
import { BATTERY_VOLTAGES } from "../systems/circuit.js";
import { navigate } from "../navigation.js";
import { createCircuitBoard } from "./components/circuit-board.js";
import { lockedSectionHtml } from "./labs-overview.js";
import { ICONS } from "./components/icons.js";

const EXPERIMENTS = [
  "9 V pille kırmızı LED'i 15 mA civarında çalıştıracak direnci bul.",
  "Direnci 220 Ω'a düşür. LED'e ne oluyor? Neden?",
  "Bir anahtar ekle ve aç. Gerilim hangi elemanın uçlarında toplanıyor?",
  "İki eşit direnci paralel bağla. Eşdeğer direnç neden yarıya iniyor?",
  "Mavi LED'i 3 V pille yakmayı dene. Neden yanmıyor?",
  "Tüm elemanları kaldır: kısa devre uyarısı neden önemli?",
];

export function createElectronicsLabScreen() {
  let board = null;

  return {
    title: "Elektronik Laboratuvarı",

    render(container, context) {
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      const section = getSectionById(context.data.sections.sections, "laboratories");
      const state = getState();
      if (!isSectionUnlocked(section, state.missions.completed, state.settings.mode)) {
        container.innerHTML = lockedSectionHtml(section, context.data);
        return;
      }

      container.innerHTML = `
        <section class="lab-screen">
          <header class="dashboard-header">
            <div>
              <p class="eyebrow">Laboratuvar Kompleksi</p>
              <h1>Elektronik Laboratuvarı</h1>
            </div>
            <a class="btn btn-ghost" href="#/bolum/laboratories">${ICONS.arrowLeft} Laboratuvarlar</a>
          </header>
          <div class="lab-layout">
            <article class="panel">
              <div class="panel-title"><span>Devre tahtası</span><span class="muted">Değerleri değiştir, sonucu anında gör</span></div>
              <div id="lab-board"></div>
            </article>
            <aside class="lab-side">
              <article class="panel">
                <div class="panel-title"><span>Formüller</span></div>
                <dl class="formula-list">
                  <div><dt>Ohm kanunu</dt><dd class="mono">V = I × R</dd></div>
                  <div><dt>Akım</dt><dd class="mono">I = V / R</dd></div>
                  <div><dt>Güç</dt><dd class="mono">P = V × I = I² × R</dd></div>
                  <div><dt>Seri bağlantı</dt><dd class="mono">R = R₁ + R₂</dd></div>
                  <div><dt>Paralel bağlantı</dt><dd class="mono">1/R = 1/R₁ + 1/R₂</dd></div>
                  <div><dt>LED ile akım</dt><dd class="mono">I = (V − V<sub>LED</sub>) / R</dd></div>
                </dl>
              </article>
              <article class="panel">
                <div class="panel-title"><span>Deney fikirleri</span></div>
                <ol class="experiment-list">${EXPERIMENTS.map((e) => `<li>${e}</li>`).join("")}</ol>
              </article>
              <p class="edu-note">Eğitim modeli: LED sabit gerilim düşümü olarak hesaplanır ve pilin iç direnci yok sayılır. Gerçek devrelerde değerler biraz farklı çıkar.</p>
            </aside>
          </div>
        </section>`;

      board = createCircuitBoard(container.querySelector("#lab-board"), {
        voltage: 9,
        voltageOptions: BATTERY_VOLTAGES,
        elements: [{ type: "resistor", ohms: 470 }, { type: "led", color: "red" }],
        palette: ["resistor", "led", "switch", "parallel"],
        maxElements: 5,
      });
    },

    destroy() {
      board?.destroy();
    },
  };
}
