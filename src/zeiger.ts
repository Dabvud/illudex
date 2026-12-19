/** Letzte Tipp-/Klickstelle: Fenster wachsen aus der Stelle, an der man getippt hat. */
export const zeiger = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener("pointerdown", e => { zeiger.x = e.clientX; zeiger.y = e.clientY; }, true);

/** Kurzer „Pop“ beim Einschalten; data-Attribut statt Klasse, damit React es beim Neuzeichnen nicht entfernt. */
export function pop(el: HTMLElement) {
  delete el.dataset.pop; void el.offsetWidth; el.dataset.pop = "";
  el.addEventListener("animationend", () => delete el.dataset.pop, { once: true });
}
