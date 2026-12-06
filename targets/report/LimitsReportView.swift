// LimitsReportView.swift
// "今日の制限": per limit, today's usage, the limit and the time left. Rendered by the report
// extension (usage never reaches JS).
import FamilyControls
import ManagedSettings
import SwiftUI

struct LimitRow: Identifiable {
  let id: String
  /// Group name; empty = a single app/category/site, shown under its own name (the token's label).
  let name: String
  let labelToken: LabelToken?
  var usedSeconds: TimeInterval
  /// nil = no limit today (weekday without a limit).
  let limitMinutes: Int?
}

enum LabelToken {
  case app(ApplicationToken)
  case category(ActivityCategoryToken)
  case web(WebDomainToken)
}

struct LimitsSummary {
  let rows: [LimitRow]
  let rateYen: Int?
}

struct LimitsReportView: View {
  let summary: LimitsSummary

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      Text("今日の制限").font(.headline)
      if summary.rows.isEmpty {
        Text("今日有効な制限はありません。").font(.subheadline).foregroundStyle(.secondary)
      }
      ForEach(summary.rows) { row in
        VStack(alignment: .leading, spacing: 6) {
          HStack {
            title(row)
            Spacer()
            Text(status(row)).font(.subheadline).foregroundStyle(.secondary).monospacedDigit()
          }
          if let limit = row.limitMinutes, limit > 0 {
            GeometryReader { geo in
              ZStack(alignment: .leading) {
                Capsule().fill(timAccent.opacity(0.14))
                Capsule().fill(timAccent)
                  .frame(width: geo.size.width * min(1, max(0, row.usedSeconds / Double(limit * 60))))
              }
            }
            .frame(height: 6)
          }
        }
        .accessibilityElement(children: .combine)
      }
    }
    .padding(.horizontal, 20)
    .padding(.vertical, 4)
    .frame(maxWidth: .infinity, alignment: .topLeading)
    .background(Color(.systemBackground))
    .onAppear { TIMReportSignal.post("limits") }
  }

  @ViewBuilder
  private func title(_ row: LimitRow) -> some View {
    if !row.name.isEmpty {
      Text(row.name).font(.body)
    } else if let token = row.labelToken {
      switch token {
      case .app(let t): Label(t)
      case .category(let t): Label(t)
      case .web(let t): Label(t)
      }
    } else {
      Text("制限").font(.body)
    }
  }

  private func minutes(_ s: TimeInterval) -> Int { Int((s / 60).rounded()) }

  private func status(_ row: LimitRow) -> String {
    let used = TIMCore.formatDuration(minutes: minutes(row.usedSeconds))
    guard let limit = row.limitMinutes else { return "\(used)／制限なし" }
    let left = limit - minutes(row.usedSeconds)
    if left <= 0 { return "\(used)／\(TIMCore.formatDuration(minutes: limit))　上限に達しました" }
    return "\(used)／\(TIMCore.formatDuration(minutes: limit))　残り\(TIMCore.formatDuration(minutes: left))"
  }
}
