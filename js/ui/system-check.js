/**
 * system-check.js — Sistem kontrol ekranı (Aşama 1)
 *
 * Oyunun temel parçalarının doğru çalıştığını tarayıcıda test eder:
 * veri dosyaları, kayıt sistemi, olay yolu, fizik formülleri ve
 * tasarım hesapları. Her yeni aşamada buraya yeni kontroller eklenecek.
 *
 * Bu ekran ileride "geliştirici araçları" olarak #/sistem adresinde kalır;
 * oyuncunun gördüğü ana ekran Aşama 2'de yapılacak dashboard olacak.
 */

import { bus, createEventBus } from "../core/event-bus.js";
import { getState, update, resetState, SCHEMA_VERSION } from "../core/game-state.js";
import { completeMission, hasActiveCareer, validatePlayerName } from "../core/actions.js";
import { isPersistent, saveJSON, loadJSON, removeKey } from "../core/storage.js";
import { applyXp, rankForLevel } from "../core/progression.js";
import * as physics from "../systems/physics.js";
import { indexCatalog, computeDesignSummary } from "../systems/engineering.js";
import { createSimulation } from "../systems/simulation.js";
import { computeMissionScore, isMissionUnlocked, getActiveMission, MISSION_STAGES } from "../systems/missions.js";
import { isSectionUnlocked } from "../systems/sections.js";
import { buildCenterModel, getActiveSectionId } from "../systems/center.js";
import { findNewAchievements, isAchievementEarned, SUPPORTED_CONDITIONS } from "../systems/achievements.js";
import { computePlayerStats } from "../core/progression.js";
import { loadMissionContent } from "../core/data-loader.js";
import { parseNumber, scoreOrder, scoreNumeric, scoreSelectRow, scoreChoice, validateTask } from "../systems/tasks.js";
import { validateMissionContent, computeReport, getGradedTasks } from "../systems/mission-runner.js";
import { solveCircuit, requiredResistor } from "../systems/circuit.js";
import { checkCircuitGoal } from "../systems/tasks.js";
import { summarizeDesign, checkDesign } from "../systems/spacecraft.js";
import { createDefaultState } from "../core/game-state.js";

/** Yaklaşık eşitlik (ondalıklı sayılar için). */
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;

/** Her kontrol { name, run } biçimindedir. run() { ok, detail } döndürür. */
function buildChecks(data, contents = []) {
  return [
    {
      name: "Veri dosyaları yüklendi",
      run: () => {
        const counts = `${data.missions.missions.length} görev, ${data.components.components.length} parça, ${data.technologies.technologies.length} teknoloji, ${data.sections.sections.length} bölüm`;
        const ok = data.missions.missions.length === 10 && data.sections.sections.length === 6;
        return { ok, detail: counts };
      },
    },
    {
      name: "Görev zinciri tutarlı",
      run: () => {
        const ids = new Set(data.missions.missions.map((m) => m.id));
        const broken = data.missions.missions.flatMap((m) =>
          (m.prerequisites ?? []).filter((p) => !ids.has(p)).map((p) => `${m.id}→${p}`)
        );
        const first = data.missions.missions[0];
        const ok = broken.length === 0 && isMissionUnlocked(first, {});
        return { ok, detail: ok ? `${MISSION_STAGES.length} aşamalı görev akışı` : `Kırık bağlantı: ${broken.join(", ")}` };
      },
    },
    {
      name: "Parça kataloğu tutarlı",
      run: () => {
        const techIds = new Set(data.technologies.technologies.map((t) => t.id));
        const bad = data.components.components.filter((c) => c.unlockedBy && !techIds.has(c.unlockedBy));
        return { ok: bad.length === 0, detail: bad.length ? `Bilinmeyen teknoloji: ${bad.map((c) => c.id).join(", ")}` : "Tüm parçalar bir teknolojiye bağlı" };
      },
    },
    {
      name: "Kayıt sistemi",
      run: () => {
        const key = "__orbit_selftest__";
        saveJSON(key, { value: 42 });
        const ok = loadJSON(key)?.value === 42;
        removeKey(key);
        return { ok, detail: isPersistent() ? "localStorage etkin (ilerleme kalıcı)" : "Geçici bellek (gizli sekme?)" };
      },
    },
    {
      name: "Oyun durumu",
      run: () => {
        const state = getState();
        return { ok: state.schemaVersion === SCHEMA_VERSION, detail: `Kayıt sürümü ${state.schemaVersion}, seviye ${state.player.level} (${rankForLevel(state.player.level)})` };
      },
    },
    {
      name: "Olay yolu",
      run: () => {
        const testBus = createEventBus();
        let received = null;
        testBus.once("ping", (payload) => (received = payload));
        testBus.emit("ping", "pong");
        testBus.emit("ping", "ikinci"); // once() ikinciyi almamalı
        return { ok: received === "pong", detail: "Yayınla / dinle / bir kez dinle" };
      },
    },
    {
      name: "Seviye sistemi",
      run: () => {
        const result = applyXp(1, 0, 260); // 100 (1→2) + 150 (2→3) = 250, 10 artar
        return { ok: result.level === 3 && result.xp === 10, detail: "260 XP → seviye 3 (+10 XP)" };
      },
    },
    {
      name: "Fizik: Ohm kanunu",
      run: () => {
        const i = physics.current(9, 450);
        return { ok: near(i, 0.02), detail: `9 V / 450 Ω = ${(i * 1000).toFixed(1)} mA` };
      },
    },
    {
      name: "Fizik: seri / paralel direnç",
      run: () => {
        const s = physics.seriesResistance([100, 200]);
        const p = physics.parallelResistance([100, 100]);
        return { ok: s === 300 && near(p, 50), detail: `Seri 100+200 = ${s} Ω, paralel 100‖100 = ${p} Ω` };
      },
    },
    {
      name: "Fizik: yörünge hızı",
      run: () => {
        const v = physics.circularOrbitVelocity(400) / 1000;
        const t = physics.orbitalPeriodMinutes(400);
        return { ok: v > 7.6 && v < 7.7, detail: `400 km: ${v.toFixed(2)} km/s, tur süresi ${t.toFixed(0)} dk` };
      },
    },
    {
      name: "Fizik: roket denklemi",
      run: () => {
        const dv = physics.rocketDeltaV(300, 1000, 368);
        return { ok: dv > 2900 && dv < 3000, detail: `Isp 300 s, 1000→368 kg: Δv ≈ ${dv.toFixed(0)} m/s` };
      },
    },
    {
      name: "Tasarım hesabı",
      run: () => {
        const catalog = indexCatalog(data.components.components);
        const design = {
          parts: [
            { componentId: "body-cubesat-1u", position: { x: 0, y: 0, z: 0 } },
            { componentId: "battery-liion-small", position: { x: 0, y: -1, z: 0 } },
            { componentId: "solar-panel-body", position: { x: 0, y: 1, z: 0 } },
          ],
        };
        const s = computeDesignSummary(design, catalog);
        const ok = s.missingComponents.length === 0 && s.totalMassKg > 0;
        return { ok, detail: `${s.totalMassKg.toFixed(2)} kg, ${s.totalCost} kredi, enerji dengesi ${s.powerBalanceW >= 0 ? "+" : ""}${s.powerBalanceW.toFixed(1)} W` };
      },
    },
    {
      name: "Simülasyon çalıştırıcısı",
      run: () => {
        // Serbest düşme: 2 saniyede hız ≈ 19.6 m/s
        const sim = createSimulation({
          initialState: { velocity: 0 },
          step: (s, dt) => ({ velocity: s.velocity + physics.CONSTANTS.g0 * dt }),
          dt: 0.01,
        });
        const { state } = sim.run(2);
        return { ok: near(state.velocity, 19.61, 0.01), detail: `Serbest düşme, 2 s → ${state.velocity.toFixed(2)} m/s` };
      },
    },
    {
      name: "Aktif görev seçimi",
      run: () => {
        const missions = data.missions.missions;
        const first = getActiveMission(missions, {})?.id;
        const second = getActiveMission(missions, { m01: { score: 80 } })?.id;
        const allDone = Object.fromEntries(missions.map((m) => [m.id, { score: 100 }]));
        const none = getActiveMission(missions, allDone);
        return { ok: first === "m01" && second === "m02" && none === null, detail: "Yeni oyun → m01, m01 sonrası → m02, hepsi bitince → yok" };
      },
    },
    {
      name: "Bölüm kilitleri",
      run: () => {
        const sections = data.sections.sections;
        const byId = (id) => sections.find((s) => s.id === id);
        const missionIds = new Set(data.missions.missions.map((m) => m.id));
        const badRefs = sections.filter((s) => s.unlockAfter && !missionIds.has(s.unlockAfter));
        const ok =
          badRefs.length === 0 &&
          isSectionUnlocked(byId("missions"), {}) &&
          !isSectionUnlocked(byId("hangar"), {}) &&
          isSectionUnlocked(byId("hangar"), { m03: {} }) &&
          isSectionUnlocked(byId("exploration"), {}, "sandbox");
        const openNow = sections.filter((s) => isSectionUnlocked(s, {})).length;
        return { ok, detail: `Yeni oyunda ${openNow}/6 bölüm açık; serbest modda hepsi açık` };
      },
    },
    {
      name: "Oyuncu adı doğrulama",
      run: () => {
        const ok = validatePlayerName("A") !== null && validatePlayerName("Ayşe") === null && validatePlayerName("x".repeat(30)) !== null;
        return { ok, detail: "Çok kısa / geçerli / çok uzun ad" };
      },
    },
    {
      name: "Harita verisi tutarlı",
      run: () => {
        const { buildings, viewBox, labToSection } = data.centerMap;
        const sectionIds = data.sections.sections.map((s) => s.id);
        const problems = [];
        for (const id of sectionIds) {
          const count = buildings.filter((b) => b.sectionId === id).length;
          if (count !== 1) problems.push(`${id}: ${count} bina`);
        }
        for (const b of buildings) {
          if (b.x < 0 || b.y < 0 || b.x + b.w > viewBox.width || b.y + b.h + 40 > viewBox.height) problems.push(`${b.id} harita dışında`);
        }
        for (const target of Object.values(labToSection)) {
          if (!sectionIds.includes(target)) problems.push(`bilinmeyen bölüm: ${target}`);
        }
        for (const m of data.missions.missions) {
          if (m.lab && !labToSection[m.lab]) problems.push(`${m.id} laboratuvarı haritada yok: ${m.lab}`);
        }
        return { ok: problems.length === 0, detail: problems.length ? problems.join(", ") : `${buildings.length} bina, her bölüm için bir bina` };
      },
    },
    {
      name: "Aktif görev binası",
      run: () => {
        const missions = data.missions.missions;
        const map = data.centerMap.labToSection;
        const first = getActiveSectionId(missions.find((m) => m.id === "m01"), map);
        const second = getActiveSectionId(missions.find((m) => m.id === "m02"), map);
        const model = buildCenterModel(data, createDefaultState());
        const activeCount = model.buildings.filter((b) => b.isActive).length;
        const openCount = model.buildings.filter((b) => b.unlocked).length;
        const ok = first === "missions" && second === "laboratories" && activeCount === 1 && openCount === 1;
        return { ok, detail: `m01 → ${first}, m02 → ${second}; yeni oyunda ${openCount} bina açık` };
      },
    },
    {
      name: "Rozet verisi tutarlı",
      run: () => {
        const list = data.achievements.achievements;
        const missionIds = new Set(data.missions.missions.map((m) => m.id));
        const ids = new Set();
        const problems = [];
        for (const a of list) {
          if (ids.has(a.id)) problems.push(`tekrar: ${a.id}`);
          ids.add(a.id);
          if (!SUPPORTED_CONDITIONS.includes(a.condition?.type)) problems.push(`${a.id}: bilinmeyen koşul`);
          if (a.condition?.type === "missionCompleted" && !missionIds.has(a.condition.missionId)) problems.push(`${a.id}: görev yok`);
        }
        return { ok: problems.length === 0, detail: problems.length ? problems.join(", ") : `${list.length} rozet, ${SUPPORTED_CONDITIONS.length} koşul türü` };
      },
    },
    {
      name: "Rozet koşulları ve istatistik",
      run: () => {
        const list = data.achievements.achievements;
        const fresh = createDefaultState();
        const sample = createDefaultState();
        sample.missions.completed = { m01: { score: 90, stars: 3 }, m02: { score: 70, stars: 2 } };
        const stats = computePlayerStats(sample);
        const newOnes = findNewAchievements(list, sample).map((a) => a.id);
        const perfect = list.find((a) => a.id === "ach-perfectionist");
        const ok =
          findNewAchievements(list, fresh).length === 0 &&
          stats.completedCount === 2 && stats.averageScore === 80 && stats.totalStars === 5 &&
          newOnes.includes("ach-first-steps") && newOnes.includes("ach-first-circuit") &&
          isAchievementEarned(perfect, sample, stats);
        return { ok, detail: `Örnek: 2 görev, ort. ${stats.averageScore}, ${stats.totalStars} yıldız → ${newOnes.length} rozet` };
      },
    },
    {
      name: "Türkçe sayı okuma",
      run: () => {
        const cases = [["7,67", 7.67], ["400.000", 400000], ["400 000", 400000], ["1.5", 1.5], ["-3,2", -3.2], ["0,35", 0.35]];
        const bad = cases.filter(([text, expected]) => !near(parseNumber(text), expected));
        const ok = bad.length === 0 && Number.isNaN(parseNumber("abc")) && Number.isNaN(parseNumber(""));
        return { ok, detail: ok ? '"7,67", "400.000", "400 000" doğru okunuyor' : `Hatalı: ${bad.map((b) => b[0]).join(", ")}` };
      },
    },
    {
      name: "Alıştırma puanlama kuralları",
      run: () => {
        const ok =
          scoreOrder(0, false) === 100 && scoreOrder(1, true) === 65 &&
          scoreNumeric([{ correct: true, attempts: 1 }, { correct: true, attempts: 2 }, { correct: false, attempts: 2 }]) === 50 &&
          scoreSelectRow(1, false) === 65 && scoreChoice(1, false) === 50 && scoreChoice(2, false) === 0;
        return { ok, detail: "Yanlış deneme ve ipucu cezaları" };
      },
    },
    {
      name: "Görev içerik dosyaları",
      run: () => {
        if (contents.length === 0) return { ok: false, detail: "Hiç görev içeriği yüklenemedi" };
        const problems = contents.flatMap(({ mission, content }) => {
          const list = validateMissionContent(content, validateTask).map((p) => `${mission.id}: ${p}`);
          if (content.missionId !== mission.id) list.push(`${mission.id}: missionId uyuşmuyor`);
          return list;
        });
        return { ok: problems.length === 0, detail: problems.length ? problems.join("; ") : `${contents.length} oynanabilir görev: ${contents.map((c) => c.mission.id).join(", ")}` };
      },
    },
    {
      name: "Görev raporu hesabı",
      run: () => {
        const entry = contents[0];
        if (!entry) return { ok: false, detail: "İçerik yok" };
        const graded = getGradedTasks(entry.content);
        const perfect = Object.fromEntries(graded.map((t) => [t.id, { score: 100 }]));
        const half = Object.fromEntries(graded.map((t) => [t.id, { score: 50 }]));
        const r1 = computeReport(entry.content, perfect);
        const r2 = computeReport(entry.content, half);
        const ok = r1.total === 100 && r1.stars === 3 && r2.total === 50 && r2.stars === 1;
        return { ok, detail: `${entry.mission.id}: hepsi 100 → ${r1.total} (${r1.stars}★), hepsi 50 → ${r2.total} (${r2.stars}★); ${r1.criteria.length} kriter` };
      },
    },
    {
      name: "Devre çözücü (Ohm kanunu)",
      run: () => {
        const led = { type: "led", color: "red" };
        const s470 = solveCircuit({ voltage: 9, elements: [{ type: "resistor", ohms: 470 }, led] });
        const s220 = solveCircuit({ voltage: 9, elements: [{ type: "resistor", ohms: 220 }, led] });
        const open = solveCircuit({ voltage: 9, elements: [{ type: "switch", closed: false }, { type: "resistor", ohms: 470 }, led] });
        const short = solveCircuit({ voltage: 9, elements: [] });
        const par = solveCircuit({ voltage: 5, elements: [{ type: "parallel", ohms: [100, 100] }] });
        const ok =
          near(s470.current, 7 / 470) && s470.elements[1].state === "normal" &&
          s220.elements[1].state === "burnt" &&
          open.status === "open" && open.elements[0].voltage === 9 &&
          short.status === "short" && near(par.current, 0.1) &&
          Math.round(requiredResistor(9, "red", 0.015)) === 467;
        return { ok, detail: `9 V + 470 Ω + LED → ${(s470.current * 1000).toFixed(1)} mA; 220 Ω → LED yanar; açık anahtarda 9 V` };
      },
    },
    {
      name: "Devre hedefi kontrolü",
      run: () => {
        const goal = { ledCurrentMinMa: 10, ledCurrentMaxMa: 20, idealMinMa: 12, idealMaxMa: 18 };
        const sol = (ohms) => solveCircuit({ voltage: 9, elements: [{ type: "resistor", ohms }, { type: "led", color: "red" }] });
        const a = checkCircuitGoal(goal, sol(470));
        const b = checkCircuitGoal(goal, sol(680));
        const c = checkCircuitGoal(goal, sol(330));
        const ok = a.correct && a.ideal && b.correct && !b.ideal && !c.correct;
        return { ok, detail: "470 Ω ideal, 680 Ω kabul, 330 Ω fazla akım" };
      },
    },
    {
      name: "Parça kataloğu (yerleşim bilgileri)",
      run: () => {
        const mounts = ["body", "internal", "face", "wing", "wrap"];
        const bad = data.components.components.filter((c) =>
          !mounts.includes(c.mount) ||
          (c.mount === "internal" && !(c.heightCm > 0)) ||
          (c.mount === "body" && !(c.internalHeightCm > 0 && c.unitsU > 0)));
        return { ok: bad.length === 0, detail: bad.length ? `Eksik: ${bad.map((c) => c.id).join(", ")}` : `${data.components.components.length} parça, hepsinin yerleşimi tanımlı` };
      },
    },
    {
      name: "Uydu tasarım hesapları",
      run: () => {
        const catalog = data.components.components;
        const rules = { maxMassKg: 1.33, maxComOffsetCm: 1, budget: 900, required: [{ category: "sensor", label: "Sensör" }] };
        const low = summarizeDesign({ bodyId: "body-cubesat-1u", stack: ["payload-camera", "battery-liion-small", "obc-basic"], faces: [], wings: [], wrap: [] }, catalog);
        const fixed = summarizeDesign({ bodyId: "body-cubesat-1u", stack: ["spacer-1cm", "spacer-1cm", "battery-liion-small", "payload-camera", "obc-basic", "sensor-temperature"], faces: [], wings: [], wrap: [] }, catalog);
        const overflow = summarizeDesign({ bodyId: "body-cubesat-1u", stack: ["payload-camera", "payload-camera", "payload-camera", "payload-camera"], faces: [], wings: [], wrap: [] }, catalog);
        const failIds = (sum) => checkDesign(sum, rules).filter((c) => !c.ok).map((c) => c.id);
        const ok =
          near(low.totalMassKg, 0.8) && failIds(low).includes("com") && failIds(low).includes("req-sensor") &&
          failIds(fixed).length === 0 && Math.abs(fixed.comOffsetCm) < 0.2 &&
          failIds(overflow).includes("fit");
        return { ok, detail: `Kamera altta: sapma ${low.comOffsetCm.toFixed(2)} cm (hata); dengeli tasarım: ${fixed.comOffsetCm.toFixed(2)} cm` };
      },
    },
    {
      name: "Laboratuvar verisi",
      run: () => {
        const labs = data.labs.labs;
        const bad = labs.filter((l) => !l.route && !l.phase);
        const open = labs.filter((l) => l.route).length;
        return { ok: labs.length === 5 && bad.length === 0, detail: `${labs.length} laboratuvar, ${open} tanesi açık` };
      },
    },
    {
      name: "Puanlama",

      run: () => {
        const score = computeMissionScore({ technical: 100, energy: 80, cost: 60, design: 70, requirements: 100 });
        // 100×0.30 + 80×0.20 + 60×0.15 + 70×0.15 + 100×0.20 = 85.5 → 86
        return { ok: score === 86, detail: `Örnek görev puanı: ${score}/100` };
      },
    },
  ];
}

function runChecks(checks) {
  return checks.map((check) => {
    try {
      return { name: check.name, ...check.run() };
    } catch (error) {
      return { name: check.name, ok: false, detail: `Hata: ${error.message}` };
    }
  });
}

/** Görev testi panelindeki özet satırı. */
function careerSummary() {
  const state = getState();
  if (!state.player.name) return "Kayıtlı kariyer yok. Önce ana menüden yeni kariyer başlat.";
  const done = Object.keys(state.missions.completed).length;
  return `${state.player.name} · seviye ${state.player.level} · ${state.player.credits} kredi · ${done}/10 görev`;
}

export function createSystemCheckScreen() {
  let unsubscribe = null;
  let disposed = false;

  return {
    title: "Sistem Kontrolü",

    async render(container, context) {
      container.innerHTML = `<p class="loading">Kontroller çalışıyor…</p>`;
      const withContent = context.data.missions.missions.filter((m) => m.contentFile);
      const contents = [];
      for (const mission of withContent) {
        try {
          contents.push({ mission, content: await loadMissionContent(mission.contentFile) });
        } catch (error) {
          console.error(error);
        }
      }
      if (disposed) return;
      const results = runChecks(buildChecks(context.data, contents));
      const passed = results.filter((r) => r.ok).length;
      const allOk = passed === results.length;

      container.innerHTML = `
        <section class="panel">
          <div class="panel-title">
            <span>Geliştirici araçları · Sistem kontrolü</span>
            <span class="status ${allOk ? "status-ok" : "status-fail"}">${passed}/${results.length} başarılı</span>
          </div>
          <h1>${allOk ? "Tüm sistemler hazır." : "Bazı sistemlerde sorun var."}</h1>
          <p>Bu ekran, oyunun temel modüllerinin doğru çalıştığını kontrol eder. Oyuncular bu ekranı görmez; geliştirme sırasında test için kullanılır.</p>
          <p><a class="btn" href="#/">Ana menüye dön</a></p>
        </section>

        <section class="panel">
          <div class="panel-title"><span>Kontroller</span></div>
          <ul class="check-list">
            ${results
              .map(
                (r) => `
              <li>
                <div>
                  <div>${r.name}</div>
                  <div class="check-detail">${r.detail ?? ""}</div>
                </div>
                <span class="status ${r.ok ? "status-ok" : "status-fail"}">${r.ok ? "TAMAM" : "HATA"}</span>
              </li>`
              )
              .join("")}
          </ul>
          <p class="edu-note">Fizik değerleri lise seviyesinde sadeleştirilmiş eğitim modelleridir; gerçek mühendislik hesaplarının yerine geçmez.</p>
        </section>

        <section class="panel">
          <div class="panel-title"><span>Kayıt testi</span></div>
          <p>Butona bas, sonra sayfayı yenile (F5 / Cmd+R). Sayaç artmaya devam ediyorsa ilerleme kaydı çalışıyor demektir.</p>
          <p class="mono">Test sayacı: <strong id="xp-readout">${getState().player.xp}</strong> XP</p>
          <button class="btn btn-primary" id="add-xp">+10 XP ekle</button>
        </section>
        <section class="panel">
          <div class="panel-title"><span>Görev testi</span></div>
          <p>Görev sistemi Aşama 5'te gelecek. O zamana kadar bölüm kilitlerini, seviye atlamayı ve rozetleri denemek için sıradaki görevi "tamamlanmış" sayabilirsin. Ödüller verilir, bildirimler görünür.</p>
          <p class="mono" id="career-readout"></p>
          <div class="form-buttons">
            <button class="btn btn-primary" id="complete-next">Sıradaki görevi tamamla (80 puan)</button>
            <button class="btn" id="complete-perfect">Tam puanla tamamla (95)</button>
            <button class="btn" id="reset-progress">İlerlemeyi sıfırla</button>
          </div>
          <p class="form-warning" id="reset-confirm" hidden>Emin misin? Tüm ilerleme silinecek. <button class="btn" id="reset-yes">Evet, sil</button></p>
        </section>
      `;
      container.querySelector("#career-readout").textContent = careerSummary();
      container.querySelector("#complete-next").disabled = !hasActiveCareer();
      container.querySelector("#complete-perfect").disabled = !hasActiveCareer();


      container.querySelector("#add-xp").addEventListener("click", () => {
        update((draft) => {
          const result = applyXp(draft.player.level, draft.player.xp, 10);
          draft.player.level = result.level;
          draft.player.xp = result.xp;
        }, "system-check:add-xp");
      });

      const completeNext = (score) => {
        const missions = context.data.missions.missions;
        const next = getActiveMission(missions, getState().missions.completed);
        if (next) completeMission(next.id, score, missions);
      };
      container.querySelector("#complete-next").addEventListener("click", () => completeNext(80));
      container.querySelector("#complete-perfect").addEventListener("click", () => completeNext(95));
      container.querySelector("#reset-progress").addEventListener("click", () => {
        container.querySelector("#reset-confirm").hidden = false;
      });
      container.querySelector("#reset-yes").addEventListener("click", () => {
        resetState();
        container.querySelector("#reset-confirm").hidden = true;
      });

      unsubscribe = bus.on("state:changed", ({ state }) => {
        const readout = container.querySelector("#xp-readout");
        if (readout) readout.textContent = `${state.player.xp} (seviye ${state.player.level})`;
        const career = container.querySelector("#career-readout");
        if (career) career.textContent = careerSummary();
        for (const id of ["#complete-next", "#complete-perfect"]) {
          const button = container.querySelector(id);
          if (button) button.disabled = !hasActiveCareer();
        }
      });

    },

    destroy() {
      disposed = true;
      unsubscribe?.();
    },
  };
}
