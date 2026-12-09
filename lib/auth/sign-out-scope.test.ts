import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * `supabase.auth.signOut()` sin argumentos es `scope: 'global'`: cierra las sesiones de la
 * cuenta en TODOS los dispositivos. Una cuenta que usan varias personas (el equipo de un
 * comercio con un solo usuario) perdía la sesión cada vez que alguien salía, y a quien
 * estaba editando la tabla de productos le salía «Unauthorized» al guardar. Cada cierre de
 * sesión dice su alcance; solo «Cerrar sesión en todos los dispositivos» usa 'global'.
 */
const ROOT = resolve(__dirname, '..', '..');
const CARPETAS = ['app', 'features', 'lib', 'components'];
const SIGN_OUT = /\.auth\.signOut\(([^)]*)\)/g;

function archivos(carpeta: string): string[] {
  return readdirSync(join(ROOT, carpeta), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => join(carpeta, f));
}

function cierres() {
  const encontrados: { donde: string; args: string }[] = [];
  for (const carpeta of CARPETAS) {
    for (const archivo of archivos(carpeta)) {
      readFileSync(join(ROOT, archivo), 'utf8')
        .split('\n')
        .forEach((linea, i) => {
          for (const [, args] of linea.matchAll(SIGN_OUT)) {
            encontrados.push({ donde: `${archivo.replace(/\\/g, '/')}:${i + 1}`, args: args.trim() });
          }
        });
    }
  }
  return encontrados;
}

describe('cerrar sesión: solo este dispositivo, salvo que se pida todo', () => {
  const llamadas = cierres();

  it('encuentra los cierres de sesión (la prueba no mira al vacío)', () => {
    expect(llamadas.length).toBeGreaterThanOrEqual(4);
  });

  it('ningún signOut() sin alcance explícito', () => {
    expect(llamadas.filter((c) => !/scope:\s*'(local|global)'/.test(c.args)).map((c) => c.donde)).toEqual([]);
  });

  it('solo «todos los dispositivos» usa global', () => {
    expect(llamadas.filter((c) => c.args.includes("'global'")).map((c) => c.donde)).toEqual([
      'app/profile/components/account-tab.tsx:122',
    ]);
  });
});
