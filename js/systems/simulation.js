/**
 * simulation.js — Simülasyon çalıştırıcısı
 *
 * Zamanla değişen sistemleri (fırlatma, yörünge, batarya şarjı, ısınma)
 * küçük ve sabit zaman adımlarıyla ilerletir.
 *
 * Neden sabit adım? Bilgisayar hızlı da olsa yavaş da olsa sonuç aynı
 * çıkar. Bu, oyunun adil ve tekrarlanabilir olmasını sağlar.
 *
 * Simülasyon sadece sayı üretir; çizmez. Çizim render/ klasöründeki
 * çiziciye aittir (2D şimdi, 3D ileride).
 */

/**
 * @param {object} options
 * @param {object} options.initialState  başlangıç değerleri (ör. { altitude: 0, velocity: 0 })
 * @param {(state: object, dt: number) => object} options.step  bir adımda durumu güncelleyen fonksiyon
 * @param {number} [options.dt=0.1]  adım süresi (saniye)
 */
export function createSimulation({ initialState, step, dt = 0.1 }) {
  let state = structuredClone(initialState);
  let time = 0;
  const history = [{ time, ...state }];

  /** Simülasyonu belirtilen süre kadar ilerletir ve geçmişi kaydeder. */
  function run(durationSeconds, { stopWhen } = {}) {
    const steps = Math.round(durationSeconds / dt);
    for (let i = 0; i < steps; i++) {
      state = step(state, dt);
      time = +(time + dt).toFixed(6);
      history.push({ time, ...state });
      if (stopWhen?.(state, time)) break;
    }
    return { time, state: structuredClone(state) };
  }

  return {
    run,
    getState: () => structuredClone(state),
    getTime: () => time,
    getHistory: () => history.slice(), // grafik çizmek için
  };
}
