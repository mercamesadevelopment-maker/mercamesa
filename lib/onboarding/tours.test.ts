import { describe, expect, it } from 'vitest';
import {
  RECORRIDOS,
  bienvenidaDe,
  claveValida,
  marcarVisto,
  recorridoDeRuta,
  recorridoParaRepetir,
  recorridoPendiente,
  rolDeRecorrido,
} from './tours';

describe('rolDeRecorrido', () => {
  it('minorista y mayorista son comprador; provider es comercio', () => {
    expect(rolDeRecorrido('retail')).toBe('comprador');
    expect(rolDeRecorrido('wholesale')).toBe('comprador');
    expect(rolDeRecorrido('provider')).toBe('comercio');
  });

  it('los demás roles no tienen recorridos', () => {
    for (const rol of ['admin', 'runner', 'logistics', 'accountant', '', null, undefined]) {
      expect(rolDeRecorrido(rol)).toBeNull();
    }
  });
});

describe('catálogo', () => {
  it('las claves no se repiten', () => {
    const claves = RECORRIDOS.map((r) => r.clave);
    expect(new Set(claves).size).toBe(claves.length);
  });

  it('cada rol tiene una sola bienvenida y una ruta no se repite por rol', () => {
    for (const rol of ['comprador', 'comercio'] as const) {
      const delRol = RECORRIDOS.filter((r) => r.rol === rol);
      expect(delRol.filter((r) => r.ruta === null)).toHaveLength(1);
      const rutas = delRol.map((r) => r.ruta).filter(Boolean);
      expect(new Set(rutas).size).toBe(rutas.length);
    }
  });

  it('todo recorrido tiene pasos, y ningún texto dice «tienda» ni «tendero»', () => {
    for (const r of RECORRIDOS) {
      expect(r.pasos.length).toBeGreaterThan(0);
      for (const p of r.pasos) {
        expect(`${p.titulo} ${p.texto}`).not.toMatch(/tienda|tendero/i);
      }
    }
  });

  it('el registro del comercio no tiene recorrido: ya es un asistente', () => {
    expect(recorridoDeRuta('/seller/onboarding', 'comercio')).toBeNull();
  });

  it('claveValida solo acepta claves del catálogo', () => {
    expect(claveValida('comprador.bienvenida')).toBe(true);
    expect(claveValida('otra')).toBe(false);
    expect(claveValida(3)).toBe(false);
  });
});

describe('recorridoPendiente', () => {
  it('primero la bienvenida, en cualquier pantalla', () => {
    expect(recorridoPendiente('/orders', 'comprador', [])?.clave).toBe('comprador.bienvenida');
    expect(recorridoPendiente('/cualquier', 'comercio', [])?.clave).toBe('comercio.bienvenida');
  });

  it('después, el del módulo de esa pantalla', () => {
    const vistos = ['comprador.bienvenida'];
    expect(recorridoPendiente('/marketplaces', 'comprador', vistos)?.clave).toBe('comprador.plazas');
    expect(recorridoPendiente('/orders/', 'comprador', vistos)?.clave).toBe('comprador.ordenes');
  });

  it('lo ya visto no vuelve a salir', () => {
    const vistos = ['comprador.bienvenida', 'comprador.plazas'];
    expect(recorridoPendiente('/marketplaces', 'comprador', vistos)).toBeNull();
  });

  it('una pantalla sin recorrido, o una subpágina, no muestra nada', () => {
    const vistos = ['comprador.bienvenida'];
    expect(recorridoPendiente('/marketplaces/placita', 'comprador', vistos)).toBeNull();
    expect(recorridoPendiente('/checkout', 'comprador', vistos)).toBeNull();
  });

  it('el recorrido de un rol no sale al otro', () => {
    expect(recorridoPendiente('/seller/dashboard', 'comprador', ['comprador.bienvenida'])).toBeNull();
  });
});

describe('recorridoParaRepetir', () => {
  it('el del módulo, o la bienvenida si la pantalla no tiene', () => {
    expect(recorridoParaRepetir('/seller/products', 'comercio').clave).toBe('comercio.productos');
    expect(recorridoParaRepetir('/notifications', 'comercio')).toBe(bienvenidaDe('comercio'));
  });
});

describe('marcarVisto', () => {
  it('agrega sin repetir', () => {
    expect(marcarVisto([], 'a')).toEqual(['a']);
    expect(marcarVisto(['a'], 'a')).toEqual(['a']);
  });
});
