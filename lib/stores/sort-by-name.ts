/**
 * Comercios en orden alfabético para un selector: sin importar mayúsculas ni
 * tildes, y con los números en su orden («Local 2» antes que «Local 10»).
 */
export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true }));
}
