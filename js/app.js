/**
 * app.js — Oyunun giriş noktası
 *
 * Sırasıyla:
 *  1. Veri dosyalarını (JSON) yükler.
 *  2. Kayıtlı oyunu yükler veya yeni oyun başlatır.
 *  3. Ekranları yönlendiriciye kaydeder ve ilk ekranı açar.
 *
 * Yeni bir ekran eklemek için: ekran dosyasını js/ui/ içinde oluştur,
 * burada import et ve registerRoute() ile bir adrese bağla.
 */

import { loadGameData } from "./core/data-loader.js";
import { initState } from "./core/game-state.js";
import { registerRoute, startRouter } from "./navigation.js";
import { createSystemCheckScreen } from "./ui/system-check.js";

export const APP_VERSION = "0.1.0"; // Aşama 1

async function boot() {
  const root = document.getElementById("app");

  try {
    const data = await loadGameData();
    initState();

    registerRoute("/sistem", createSystemCheckScreen);
    // Aşama 2'de: registerRoute("/panel", createDashboardScreen);

    startRouter(root, { data, version: APP_VERSION }, "/sistem");

    // Hata ayıklama için: tarayıcı konsolunda ORBIT yazarak verilere bakılabilir.
    window.ORBIT = { data, version: APP_VERSION };
    console.info(`PROJECT ORBIT v${APP_VERSION} başlatıldı.`);
  } catch (error) {
    console.error(error);
    root.innerHTML = `
      <section class="panel">
        <div class="panel-title"><span>Başlatma hatası</span><span class="status status-fail">HATA</span></div>
        <h1>Oyun başlatılamadı.</h1>
        <p>${error.message}</p>
        <p class="edu-note">Ayrıntılar için tarayıcı konsolunu açın (F12 veya Cmd+Option+I).</p>
      </section>`;
  }
}

boot();
