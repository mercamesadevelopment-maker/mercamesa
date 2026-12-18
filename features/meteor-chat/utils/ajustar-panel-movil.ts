const ESTILO_ID = 'mm-carolina-movil';

/**
 * En celular (≤ 480 px) el CSS del widget pone el panel a pantalla completa, pero
 * al cargar el chat su script le escribe al iframe el alto del contenido como estilo
 * en línea (`resize` → `style.height`), que le gana a ese CSS: el panel quedaba
 * bajito y pegado arriba. Esta regla con `!important` lo devuelve a pantalla
 * completa. En escritorio no cambia nada. Es un arreglo nuestro sobre su widget
 * (`v1.js`, clase `.f` del iframe): si Meteor lo corrige, se quita.
 */
const PARCHE = `@media (max-width: 480px) {
  .f.o { inset: 0 !important; width: 100% !important; height: 100% !important; max-height: none !important; border-radius: 0 !important; }
}`;

/** El host del widget: un `div[data-p]` en `body`, con shadow DOM abierto y el botón `.l`. */
function aplicar(): boolean {
  for (const el of Array.from(document.body.children)) {
    const raiz = (el as HTMLElement).shadowRoot;
    if (!raiz || !el.hasAttribute('data-p') || !raiz.querySelector('button.l')) continue;
    if (!raiz.getElementById(ESTILO_ID)) {
      const estilo = document.createElement('style');
      estilo.id = ESTILO_ID;
      estilo.textContent = PARCHE;
      raiz.appendChild(estilo);
    }
    return true;
  }
  return false;
}

/** Espera a que el widget se monte y le aplica el arreglo. Devuelve cómo dejar de esperar. */
export function ajustarPanelMovil(): () => void {
  if (aplicar()) return () => {};
  const observador = new MutationObserver(() => {
    if (aplicar()) observador.disconnect();
  });
  observador.observe(document.body, { childList: true });
  return () => observador.disconnect();
}
