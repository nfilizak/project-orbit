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
import { setGameData, awardAchievements } from "./core/actions.js";
import { registerRoute, startRouter } from "./navigation.js";
import { createMainMenuScreen } from "./ui/main-menu.js";
import { createDashboardScreen } from "./ui/dashboard.js";
import { createSectionPreviewScreen } from "./ui/section-preview.js";
import { createSystemCheckScreen } from "./ui/system-check.js";
import { createCenterScreen } from "./ui/center-screen.js";
import { initCenterNav } from "./ui/center-nav.js";
import { createProfileScreen } from "./ui/profile.js";
import { initToasts } from "./ui/components/toast.js";
import { createMissionsListScreen } from "./ui/missions-list.js";
import { createMissionScreen } from "./ui/mission-screen.js";
import { createLabsOverviewScreen } from "./ui/labs-overview.js";
import { createElectronicsLabScreen } from "./ui/electronics-lab.js";
import { createDesignerScreen } from "./ui/designer-screen.js";

export const APP_VERSION = "0.7.0"; // Aşama 6 ve 7

async function boot() {
  const root = document.getElementById("app");

  try {
    const data = await loadGameData();
    setGameData(data);
    initState();
    // Eski kayıtlarda koşulu sağlanmış ama kaydedilmemiş rozetleri sessizce ekle
    // (bildirimler henüz başlatılmadığı için ekranda bildirim çıkmaz).
    awardAchievements();
    initToasts(document.getElementById("toasts"));

    registerRoute("/", createMainMenuScreen);
    registerRoute("/panel", createDashboardScreen);
    registerRoute("/merkez", createCenterScreen);
    registerRoute("/profil", createProfileScreen);
    // Gerçek ekranı olan bölümler genel "/bolum/:id" kalıbından ÖNCE kaydedilir.
    registerRoute("/bolum/missions", createMissionsListScreen);
    registerRoute("/bolum/laboratories", createLabsOverviewScreen);
    registerRoute("/bolum/engineering", createDesignerScreen);
    registerRoute("/lab/elektronik", createElectronicsLabScreen);
    registerRoute("/bolum/:id", createSectionPreviewScreen);
    registerRoute("/gorev/:id", createMissionScreen);
    registerRoute("/sistem", createSystemCheckScreen);

    const context = { data, version: APP_VERSION };
    startRouter(root, context, "/");
    initCenterNav(document.getElementById("center-nav"), context);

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
