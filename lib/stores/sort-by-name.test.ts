import { describe, expect, it } from 'vitest';
import { sortByName } from './sort-by-name';

describe('sortByName: el selector de comercios del comerciante', () => {
  it('ordena alfabéticamente sin importar mayúsculas, tildes ni el orden en que llegan', () => {
    const r = sortByName([
      { id: '1', name: 'frutas y verduras Diana' },
      { id: '2', name: 'Ábaco Carnes' },
      { id: '3', name: 'TIENDA DE HORTALIZAS' },
      { id: '4', name: 'Distri Todo' },
    ]);
    expect(r.map((s) => s.name)).toEqual(['Ábaco Carnes', 'Distri Todo', 'frutas y verduras Diana', 'TIENDA DE HORTALIZAS']);
  });

  it('los números van en su orden y no cambia la lista original', () => {
    const lista = [{ name: 'Local 10' }, { name: 'Local 2' }];
    expect(sortByName(lista).map((s) => s.name)).toEqual(['Local 2', 'Local 10']);
    expect(lista[0].name).toBe('Local 10');
  });
});
