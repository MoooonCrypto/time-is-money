import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";

import { defaultConfig } from "../../domain/config";
import { saveRule } from "../../domain/rules";
import { ProProvider } from "../../state/Pro";
import { RuleEditor } from "../RuleEditor";

function renderEditor(ui: React.ReactElement) {
  return render(<ProProvider>{ui}</ProProvider>);
}

const mockPick = jest.fn();
jest.mock("../../native/screenTime", () => ({
  screenTime: {
    kind: "mock",
    pickApps: (...args: unknown[]) => mockPick(...args),
    getSelectionSummary: () => ({ applicationCount: 1, categoryCount: 0, webDomainCount: 0 }),
  },
}));

const picked = { selectionId: "sel1", applicationCount: 1, categoryCount: 0, webDomainCount: 0, relation: null };
const limitDraft = { name: "X", kind: "limit" as const, windowStartMinute: null, windowEndMinute: null, windowDays: [], extraWindows: [], selectionId: "s", mode: "daily" as const, dailyLimitMinutes: 20, weeklyLimitMinutes: Array(7).fill(null) };

describe("RuleEditor", () => {
  beforeEach(() => mockPick.mockReset());

  test("new template: a starting point, an app, save (starts switched off)", async () => {
    mockPick.mockResolvedValue(picked);
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderEditor(<RuleEditor config={defaultConfig()} ruleId={null} onSave={onSave} />);
    expect(screen.getByTestId("rule-save").props.accessibilityState.disabled).toBe(true); // no name, no app
    await fireEvent.changeText(screen.getByTestId("template-name"), "おやすみモード");
    await fireEvent.press(screen.getByText("アプリを選ぶ"));
    await waitFor(() => expect(screen.getByText("アプリ1件")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("rule-save"));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const result = onSave.mock.calls[0][0];
    expect(result.timing).toBe("immediate");
    expect(result.config.rules[0]).toMatchObject({ name: "おやすみモード", enabled: false });
    expect(result.config.rules[0].versions[0]).toMatchObject({ kind: "window", selectionId: "sel1", windowStartMinute: 1320, windowEndMinute: 420, windowDays: [0, 1, 2, 3, 4, 5, 6] });
  });

  test("window: weekdays can be switched off; at least one must stay", async () => {
    mockPick.mockResolvedValue(picked);
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderEditor(<RuleEditor config={defaultConfig()} ruleId={null} onSave={onSave} />);
    await fireEvent.changeText(screen.getByTestId("template-name"), "仕事");
    await fireEvent.press(screen.getByText("アプリを選ぶ"));
    await waitFor(() => expect(screen.getByText("アプリ1件")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("day-1")); // Monday off
    await fireEvent.press(screen.getByTestId("rule-save"));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].config.rules[0].versions[0].windowDays).toEqual([0, 2, 3, 4, 5, 6]);
  });

  test("limit: pick a preset", async () => {
    mockPick.mockResolvedValue(picked);
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderEditor(<RuleEditor config={defaultConfig()} ruleId={null} onSave={onSave} />);
    await fireEvent.changeText(screen.getByTestId("template-name"), "SNS");
    await fireEvent.press(screen.getByText("上限時間"));
    await fireEvent.press(screen.getByText("アプリを選ぶ"));
    await waitFor(() => expect(screen.getByText("アプリ1件")).toBeTruthy());
    await fireEvent.press(screen.getByText("20分"));
    await fireEvent.press(screen.getByTestId("rule-save"));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].config.rules[0].versions[0]).toMatchObject({ kind: "limit", mode: "daily", dailyLimitMinutes: 20 });
  });

  test("raising an existing limit takes effect tomorrow", async () => {
    const created = saveRule(defaultConfig(), null, limitDraft, null, new Date());
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderEditor(<RuleEditor config={created.config} ruleId={created.ruleId} onSave={onSave} />);
    await fireEvent.press(screen.getByText("1時間"));
    await fireEvent.press(screen.getByTestId("rule-save"));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].timing).toBe("nextDay");
  });

  test("limit, weekly mode: a weekday can be 制限なし", async () => {
    mockPick.mockResolvedValue(picked);
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderEditor(<RuleEditor config={defaultConfig()} ruleId={null} onSave={onSave} />);
    await fireEvent.changeText(screen.getByTestId("template-name"), "SNS");
    await fireEvent.press(screen.getByText("上限時間"));
    await fireEvent.press(screen.getByText("アプリを選ぶ"));
    await waitFor(() => expect(screen.getByText("アプリ1件")).toBeTruthy());
    await fireEvent.press(screen.getByText("曜日別"));
    await fireEvent(screen.getByTestId("weekday-0-switch"), "valueChange", false);
    expect(screen.getByText("制限なし")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rule-save"));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const v = onSave.mock.calls[0][0].config.rules[0].versions[0];
    expect(v.mode).toBe("weekly");
    expect(v.weeklyLimitMinutes[0]).toBeNull();
    expect(v.weeklyLimitMinutes[1]).toBe(30);
  });
});
