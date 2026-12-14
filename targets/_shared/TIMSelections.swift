// TIMSelections.swift
// Opaque FamilyActivitySelection storage. Tokens never leave native code;
// TypeScript only sees selection ids and counts.

import FamilyControls
import Foundation
import ManagedSettings

public enum TIMSelectionRelation: String {
  case same
  case superset  // new selection contains everything the base had (only tightens)
  case other     // something was removed (loosens)
}

public enum TIMSelections {
  /// A selection id that stands for every app and website (tokens cannot be built in code, so this
  /// is a marker handled by the shield code, not a stored FamilyActivitySelection).
  public static let allAppsId = "tim.all"
  public static func isAll(_ id: String?) -> Bool { id == allAppsId }

  static func key(_ id: String) -> String { TIMConstants.selectionKeyPrefix + id }

  public static func load(_ id: String, store: TIMStore = .shared) -> FamilyActivitySelection? {
    guard let data = store.defaults?.data(forKey: key(id)) else { return nil }
    return try? JSONDecoder().decode(FamilyActivitySelection.self, from: data)
  }

  public static func save(_ selection: FamilyActivitySelection, id: String, store: TIMStore = .shared) {
    guard let data = try? JSONEncoder().encode(selection) else { return }
    store.defaults?.set(data, forKey: key(id))
  }

  public static func delete(_ id: String, store: TIMStore = .shared) {
    store.defaults?.removeObject(forKey: key(id))
  }

  public static func allIds(store: TIMStore = .shared) -> [String] {
    guard let dict = store.defaults?.dictionaryRepresentation() else { return [] }
    return dict.keys.filter { $0.hasPrefix(TIMConstants.selectionKeyPrefix) }
      .map { String($0.dropFirst(TIMConstants.selectionKeyPrefix.count)) }
  }

  public static func isEmpty(_ s: FamilyActivitySelection) -> Bool {
    return s.applicationTokens.isEmpty && s.categoryTokens.isEmpty && s.webDomainTokens.isEmpty
  }

  /// Everything monitored: the union of the selections of all rules effective on `dayKey`
  /// (deleted rules and rules not yet in effect are left out). An item in two rules is counted once.
  /// nil = no targets (no rules), so nothing is monitored or reported.
  public static func union(config: TIMConfig, dayKey: String, store: TIMStore = .shared)
    -> (selection: FamilyActivitySelection, ids: [String])?
  {
    var apps = Set<ApplicationToken>()
    var cats = Set<ActivityCategoryToken>()
    var webs = Set<WebDomainToken>()
    var ids: [String] = []
    for rule in config.rules.prefix(TIMConstants.maxRules) {
      guard let version = TIMCore.effectiveVersion(rule, dayKey: dayKey),
        let id = version.selectionId,
        let selection = load(id, store: store),
        !isEmpty(selection)
      else { continue }
      apps.formUnion(selection.applicationTokens)
      cats.formUnion(selection.categoryTokens)
      webs.formUnion(selection.webDomainTokens)
      ids.append(id)
    }
    guard !ids.isEmpty else { return nil }
    var merged = FamilyActivitySelection()
    merged.applicationTokens = apps
    merged.categoryTokens = cats
    merged.webDomainTokens = webs
    return (merged, ids)
  }

  public static func relation(new: FamilyActivitySelection, base: FamilyActivitySelection) -> TIMSelectionRelation {
    let sameApps = new.applicationTokens == base.applicationTokens
    let sameCats = new.categoryTokens == base.categoryTokens
    let sameWeb = new.webDomainTokens == base.webDomainTokens
    if sameApps && sameCats && sameWeb { return .same }
    if new.applicationTokens.isSuperset(of: base.applicationTokens)
      && new.categoryTokens.isSuperset(of: base.categoryTokens)
      && new.webDomainTokens.isSuperset(of: base.webDomainTokens)
    {
      return .superset
    }
    return .other
  }
}
