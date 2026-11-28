/**
 * event-bus.js — Olay yolu
 *
 * Modüllerin birbirini doğrudan çağırmadan haberleşmesini sağlar.
 * Örnek: Görev sistemi "mission:completed" olayını yayınlar;
 * dashboard, ilerleme sistemi ve ses sistemi bu olayı dinler.
 * Böylece bir modül değiştiğinde diğerleri bozulmaz.
 *
 * Kullanım:
 *   const kapat = bus.on("state:changed", (veri) => { ... });
 *   bus.emit("state:changed", { ... });
 *   kapat(); // dinlemeyi bırak
 */

export function createEventBus() {
  /** @type {Map<string, Set<Function>>} */
  const listeners = new Map();

  function on(eventName, handler) {
    if (!listeners.has(eventName)) listeners.set(eventName, new Set());
    listeners.get(eventName).add(handler);
    return () => off(eventName, handler);
  }

  function once(eventName, handler) {
    const unsubscribe = on(eventName, (payload) => {
      unsubscribe();
      handler(payload);
    });
    return unsubscribe;
  }

  function off(eventName, handler) {
    listeners.get(eventName)?.delete(handler);
  }

  function emit(eventName, payload) {
    const handlers = listeners.get(eventName);
    if (!handlers) return;
    // Kopya üzerinde dön: bir dinleyici kendini kaldırırsa döngü bozulmasın.
    for (const handler of [...handlers]) {
      try {
        handler(payload);
      } catch (error) {
        console.error(`[event-bus] "${eventName}" dinleyicisinde hata:`, error);
      }
    }
  }

  return { on, once, off, emit };
}

/** Oyunun tamamında kullanılan tek olay yolu. */
export const bus = createEventBus();
