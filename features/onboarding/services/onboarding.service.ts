/** Guarda en la cuenta que ya vio ese recorrido guiado. Si falla, a lo sumo se lo vuelve a mostrar otro día. */
export async function marcarRecorridoVisto(clave: string): Promise<void> {
  try {
    await fetch('/api/profile/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clave }),
    });
  } catch {
    // Sin red: queda visto en esta sesión.
  }
}
