import { describe, expect, test } from "vitest";
import { dropPosition, isSamePlace } from "./positions";

const column = [
  { id: "a", position: 1 },
  { id: "b", position: 2 },
  { id: "c", position: 4 },
];

describe("dropPosition", () => {
  test("[P2] dropping at the top goes above the first card", () => {
    expect(dropPosition(column, 0)).toBe(0);
  });
  test("[P2] dropping at the bottom goes below the last card", () => {
    expect(dropPosition(column, 3)).toBe(5);
  });
  test("[P2] dropping between two cards takes the midpoint", () => {
    expect(dropPosition(column, 2)).toBe(3);
    expect(dropPosition(column, 1)).toBe(1.5);
  });
  test("[P2] an empty column gets position 1", () => {
    expect(dropPosition([], 0)).toBe(1);
  });
});

describe("isSamePlace", () => {
  test("[P2] dropping a card back onto its own place changes nothing", () => {
    expect(isSamePlace(column, "b", 1)).toBe(true);
    expect(isSamePlace(column, "b", 0)).toBe(false);
  });
});
