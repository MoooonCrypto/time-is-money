import { shackleLift, shacklePath } from "../LockIcon";

describe("lock geometry", () => {
  test("closed: the right leg goes into the body, no lift", () => {
    expect(shacklePath(1)).toBe("M40 60 V38 A20 20 0 0 1 80 38 V60.00");
    expect(shackleLift(1)).toBeCloseTo(0);
  });
  test("open: the right leg is lifted clear of the body and the shackle rises", () => {
    expect(shacklePath(0)).toBe("M40 60 V38 A20 20 0 0 1 80 38 V34.00");
    expect(shackleLift(0)).toBe(-8);
  });
});
