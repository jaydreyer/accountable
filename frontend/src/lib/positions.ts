/**
 * Where a dropped card goes in an open column (P2, spec "Card order").
 * `others` is the target column without the moving card, in order; `index` is where it lands.
 */
export interface Positioned {
  id: string;
  position: number;
}

export function dropPosition(others: Positioned[], index: number): number {
  if (others.length === 0) return 1;
  if (index <= 0) return others[0].position - 1;
  if (index >= others.length) return others[others.length - 1].position + 1;
  return (others[index - 1].position + others[index].position) / 2;
}

/** True when a card is dropped back where it started, so nothing needs saving. */
export function isSamePlace(column: Positioned[], movingId: string, index: number): boolean {
  return column.findIndex((card) => card.id === movingId) === index;
}
