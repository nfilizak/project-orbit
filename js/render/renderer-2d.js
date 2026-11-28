/**
 * renderer-2d.js — 2D çizici
 *
 * Uzay aracını ve simülasyon sahnelerini ekrana çizer.
 *
 * 3D'ye geçiş için tasarım fikri:
 *   Oyun mantığı çiziciye sadece bir "sahne tanımı" (düz veri) verir:
 *     { objects: [ { type: "part", componentId, position: {x,y,z}, rotation } ] }
 *   Bu çizici bunu Canvas ile 2D çizer. İleride renderer-3d.js aynı
 *   mount / render / destroy fonksiyonlarını Three.js ile uygular.
 *   Oyunun geri kalanı hangi çizicinin kullanıldığını bilmez.
 *
 * Aşama 7'de (uzay aracı tasarım ekranı) asıl çizim kodu yazılacak.
 */

export class Renderer2D {
  constructor() {
    this.canvas = null;
    this.context = null;
  }

  /** Çiziciyi bir HTML kutusuna yerleştirir. */
  mount(container) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "renderer-2d";
    container.appendChild(this.canvas);
    this.context = this.canvas.getContext("2d");
    this.resize();
  }

  resize() {
    if (!this.canvas) return;
    const { clientWidth, clientHeight } = this.canvas.parentElement;
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = clientWidth * ratio;
    this.canvas.height = clientHeight * ratio;
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /** Sahne tanımını çizer. (Şimdilik sadece arka planı temizler.) */
  render(scene) {
    if (!this.context) return;
    const { width, height } = this.canvas;
    this.context.clearRect(0, 0, width, height);
    void scene; // Aşama 7'de kullanılacak
  }

  destroy() {
    this.canvas?.remove();
    this.canvas = null;
    this.context = null;
  }
}
