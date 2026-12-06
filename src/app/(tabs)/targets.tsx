// 制限アプリ: every limit as a list (name, today's limit, state). Tap to edit or delete; add with ＋.
import { router } from "expo-router";
import React from "react";

import { NoRules, RuleRows, useRuleRows } from "../../components/RuleList";
import { TabHeader } from "../../components/TabHeader";
import { MAX_RULES } from "../../domain/config";
import { useAppStore } from "../../state/AppStore";
import { Button, InlineNotice, Page, Row, Section } from "../../ui/components";

export default function Targets() {
  const store = useAppStore();
  const { statuses } = useRuleRows();
  const canEdit = store.screenTimeStatus === "approved";
  const full = store.config.rules.length >= MAX_RULES;

  return (
    <Page>
      <TabHeader title="制限アプリ" />
      {!canEdit && store.screenTimeStatus !== "checking" ? (
        <InlineNotice icon="hourglass" text="スクリーンタイムを許可すると制限を使えます。" action={<Button kind="text" title="許可" onPress={() => router.push("/permissions")} />} />
      ) : null}
      <Section
        footer={`上限を緩める変更（引き上げ、制限なし、アプリの除外、削除）は翌日から反映されます。${full ? `制限は${MAX_RULES}件までです。` : ""}`}
      >
        {statuses.length === 0 ? <NoRules /> : <RuleRows showPending />}
        {canEdit && !full ? <Row testID="add-limit" title="制限を追加" accent onPress={() => router.push("/limit-editor")} /> : null}
      </Section>
    </Page>
  );
}
