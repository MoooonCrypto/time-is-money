import { act, render, screen } from "@testing-library/react-native";
import React from "react";

import { WelcomeHero } from "../../components/WelcomeHero";
import { BrandMark, Glyph, ProgressCapsules } from "../art";

describe("SVG art", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("renders every artwork without throwing", async () => {
    await render(
      <>
        <BrandMark />
        <Glyph kind="hourglass" />
        <Glyph kind="bell" />
        <Glyph kind="lock" />
        <ProgressCapsules count={4} index={1} />
      </>,
    );
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByLabelText("ステップ 2 / 4")).toBeTruthy();
  });

  test("welcome hero shows the demo conversion", async () => {
    await render(<WelcomeHero />);
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId("welcome-hero")).toBeTruthy();
    expect(screen.getByLabelText("たとえば、時給1,500円で2時間なら、3,000円")).toBeTruthy();
  });
});
