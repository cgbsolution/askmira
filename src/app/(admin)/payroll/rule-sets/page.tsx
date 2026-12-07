"use client";

import { BadgeCheck, CalendarDays, FileJson, ShieldAlert } from "lucide-react";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataPanel } from "@/components/common/DataPanel";
import { PageShell } from "@/components/common/PageShell";
import { RequireRole } from "@/components/common/RequireRole";
import { apiMessage, formatMoment, RULE_TYPE_LABEL } from "@/components/payroll/labels";
import { NewRuleSetDialog } from "@/components/payroll/NewRuleSetDialog";
import { StatutoryUpdates } from "@/components/payroll/StatutoryUpdates";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useApiQuery } from "@/hooks/useApiQuery";
import { post } from "@/lib/api";
import { ADMIN } from "@/lib/access";
import type { RuleSet, RuleStandard } from "@/lib/types/payroll";
import { formatDay } from "@/lib/utils";

/** Built-in standards are national: they sit in their type's India group. */
const STANDARD_JURISDICTION = "IN";

/** "Replaced by version 3 from 1 Nov 2026 (awaiting approval)". */
function replacedBy(standard: RuleStandard): string {
  const from = standard.replaced_by_effective_from
    ? ` from ${formatDay(standard.replaced_by_effective_from, true)}`
    : "";
  const approval = standard.replaced_by_approved === false ? " (awaiting approval)" : "";
  return `Replaced by version ${standard.replaced_by_version}${from}${approval}`;
}

/** The standards payroll applies on top of `version`: those of its type whose
 *  keys it does not set, for the part of it on or after each standard's date. */
function standardsWith(version: RuleSet, standards: RuleStandard[]): RuleStandard[] {
  const own = version.rules ?? {};
  return standards.filter(
    (standard) =>
      standard.rule_type === version.rule_type &&
      version.jurisdiction === STANDARD_JURISDICTION &&
      standard.keys.length > 0 &&
      !standard.keys.some((key) => key in own) &&
      (!version.effective_to || version.effective_to >= standard.effective_from),
  );
}

/**
 * Statutory rule sets and the Compliance SME's sign-off.
 *
 * Read-only rules: a correction is a new effective-dated version, never an
 * edit. Nothing here is seeded — every version on screen was entered by a
 * person, and payroll refuses any that has not been approved. AskMiraa's own
 * built-in standards are listed beside them, so every rule payroll applies is
 * on this page.
 */
export default function RuleSetsPage() {
  const { data, error, isLoading, reload } = useApiQuery<RuleSet[]>("/payroll/rule-sets");
  const { data: standardsData, reload: reloadStandards } =
    useApiQuery<RuleStandard[]>("/payroll/rule-sets/standards");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [approving, setApproving] = useState<RuleSet | null>(null);
  const standards = useMemo(() => standardsData ?? [], [standardsData]);

  // Each type's versions, with the built-in standards of that type beside them:
  // a type with only a standard (pay pro-rating, say) still gets its group.
  const groups = useMemo(() => {
    const map = new Map<string, { versions: RuleSet[]; standards: RuleStandard[] }>();
    for (const row of data ?? []) {
      const key = `${row.rule_type}|${row.jurisdiction}`;
      const group = map.get(key) ?? { versions: [], standards: [] };
      group.versions.push(row);
      map.set(key, group);
    }
    for (const standard of standards) {
      const key = `${standard.rule_type}|${STANDARD_JURISDICTION}`;
      const group = map.get(key) ?? { versions: [], standards: [] };
      group.standards.push(standard);
      map.set(key, group);
    }
    return [...map.entries()];
  }, [data, standards]);

  const selected = (data ?? []).find((row) => row.id === selectedId) ?? null;
  const selectedStandard = standards.find((standard) => standard.code === selectedCode) ?? null;
  const appliedWith = selected ? standardsWith(selected, standards) : [];
  const inForce = standards.filter((standard) => standard.status === "in_force");

  const refresh = () => {
    reload();
    reloadStandards();
  };

  const approve = async () => {
    if (!approving) return;
    try {
      await post<RuleSet>(`/payroll/rule-sets/${approving.id}/approve`, { attest: true });
      toast.success("Rule set approved.");
      refresh();
    } catch (caught) {
      toast.error(apiMessage(caught, "Could not approve this rule set."));
      throw caught;
    }
  };

  return (
    <PageShell
      title="Rule sets"
      description="Versioned statutory rules, effective-dated by jurisdiction. Payroll computes only against approved versions, plus the built-in standards listed beside them."
      actions={
        <RequireRole roles={ADMIN}>
          <NewRuleSetDialog onCreated={refresh} />
        </RequireRole>
      }
    >
      <Alert variant="warning">
        <ShieldAlert />
        <AlertTitle>Rates come from your Compliance SME, not from AskMiraa</AlertTitle>
        <AlertDescription>
          No statutory rate ships with the product. Each version is entered with its source and
          approved by someone other than the person who entered it.
        </AlertDescription>
      </Alert>

      {inForce.map((standard) => (
        <Alert key={standard.code}>
          <CalendarDays />
          <AlertTitle>{standard.title}</AlertTitle>
          <AlertDescription>
            From {formatDay(standard.effective_from, true)}: {standard.summary} {standard.example} To
            change it: {standard.change} Built-in standard, added{" "}
            {formatDay(standard.added_on, true)}; listed under its type below.
          </AlertDescription>
        </Alert>
      ))}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <DataPanel
          title="Versions"
          isLoading={isLoading && !data}
          error={error?.detail}
          onRetry={refresh}
          isEmpty={groups.length === 0}
          empty={{
            icon: FileJson,
            title: "No rule sets entered",
            description:
              "Payroll cannot compute until PF and income tax rules — and each state's Professional Tax — are entered and approved.",
          }}
        >
          {data && data.length === 0 && (
            <p className="px-5 pt-3 text-sm text-muted-foreground">
              No versions entered yet. Payroll cannot compute until PF and income tax rules — and each
              state&apos;s Professional Tax — are entered and approved.
            </p>
          )}
          <div className="divide-y divide-border">
            {groups.map(([key, group]) => {
              const ruleType = group.versions[0]?.rule_type ?? group.standards[0]?.rule_type ?? "";
              const jurisdiction = group.versions[0]?.jurisdiction ?? STANDARD_JURISDICTION;
              return (
                <div key={key} className="px-5 py-3">
                  <p className="text-sm font-semibold text-foreground">
                    {RULE_TYPE_LABEL[ruleType] ?? ruleType} · {jurisdiction}
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {group.standards.map((standard) => (
                      <li key={standard.code}>
                        <Button
                          variant={selectedCode === standard.code ? "secondary" : "ghost"}
                          className="h-auto w-full justify-between gap-3 px-3 py-2 text-left"
                          onClick={() => {
                            setSelectedCode(standard.code);
                            setSelectedId(null);
                          }}
                        >
                          <span className="min-w-0">
                            <span className="block text-sm whitespace-normal">
                              Built-in: {standard.title}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {formatDay(standard.effective_from, true)} – open · added{" "}
                              {formatDay(standard.added_on, true)}
                            </span>
                          </span>
                          <Badge variant={standard.status === "in_force" ? "accent" : "muted"}>
                            {standard.status === "in_force" ? "In force" : "Replaced"}
                          </Badge>
                        </Button>
                      </li>
                    ))}
                    {group.versions.map((row) => (
                      <li key={row.id}>
                        <Button
                          variant={selectedId === row.id ? "secondary" : "ghost"}
                          className="h-auto w-full justify-between gap-3 px-3 py-2 text-left"
                          onClick={() => {
                            setSelectedId(row.id);
                            setSelectedCode(null);
                          }}
                        >
                          <span className="min-w-0">
                            <span className="block text-sm">Version {row.version}</span>
                            <span className="block text-xs text-muted-foreground">
                              {formatDay(row.effective_from, true)} –{" "}
                              {row.effective_to ? formatDay(row.effective_to, true) : "open"}
                            </span>
                          </span>
                          <Badge variant={row.is_approved ? "success" : "warning"}>
                            {row.is_approved ? "Approved" : "Awaiting approval"}
                          </Badge>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </DataPanel>

        <Card tier="tier1" className="h-fit">
          {selectedStandard ? (
            <>
              <CardHeader>
                <CardTitle>{selectedStandard.title}</CardTitle>
                <CardDescription>
                  Built-in standard · {RULE_TYPE_LABEL[selectedStandard.rule_type] ?? selectedStandard.rule_type} ·
                  applies from {formatDay(selectedStandard.effective_from, true)} with no version or approval
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                  <dt className="text-muted-foreground">Status</dt>
                  <dd>
                    {selectedStandard.status === "in_force" ? "In force" : replacedBy(selectedStandard)}
                  </dd>
                  <dt className="text-muted-foreground">Source</dt>
                  <dd>AskMiraa payroll standard, for every workspace</dd>
                  <dt className="text-muted-foreground">Added</dt>
                  <dd>{formatDay(selectedStandard.added_on, true)}</dd>
                  <dt className="text-muted-foreground">What it does</dt>
                  <dd>{selectedStandard.summary}</dd>
                  <dt className="text-muted-foreground">Before</dt>
                  <dd>{selectedStandard.before}</dd>
                  <dt className="text-muted-foreground">Now</dt>
                  <dd>{selectedStandard.after}</dd>
                  <dt className="text-muted-foreground">Example</dt>
                  <dd>{selectedStandard.example}</dd>
                  <dt className="text-muted-foreground">To change it</dt>
                  <dd>{selectedStandard.change}</dd>
                  <dt className="text-muted-foreground">Earlier months</dt>
                  <dd>Months ending before its date recompute exactly as they were paid.</dd>
                </dl>
                <p className="text-xs text-muted-foreground">What a version would say to the same effect:</p>
                <ScrollArea className="max-h-60 rounded-md border border-border bg-muted/40">
                  <pre className="p-3 text-xs whitespace-pre-wrap text-foreground">
                    {JSON.stringify(selectedStandard.rules, null, 2)}
                  </pre>
                </ScrollArea>
              </CardContent>
            </>
          ) : selected ? (
            <>
              <CardHeader>
                <CardTitle>
                  {RULE_TYPE_LABEL[selected.rule_type] ?? selected.rule_type} ·{" "}
                  {selected.jurisdiction} · version {selected.version}
                </CardTitle>
                <CardDescription>
                  Effective {formatDay(selected.effective_from, true)}
                  {selected.effective_to ? ` to ${formatDay(selected.effective_to, true)}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                  <dt className="text-muted-foreground">Source</dt>
                  <dd>{selected.source_reference ?? "—"}</dd>
                  <dt className="text-muted-foreground">Entered</dt>
                  <dd>
                    {formatMoment(selected.created_at)}
                    {selected.created_by_name ? ` by ${selected.created_by_name}` : ""}
                  </dd>
                  <dt className="text-muted-foreground">Approved</dt>
                  <dd>
                    {selected.is_approved
                      ? `${formatMoment(selected.approved_at)}${selected.approved_by_name ? ` by ${selected.approved_by_name}` : ""}`
                      : "Not yet"}
                  </dd>
                  {selected.notes && (
                    <>
                      <dt className="text-muted-foreground">Notes</dt>
                      <dd>{selected.notes}</dd>
                    </>
                  )}
                </dl>
                <ScrollArea className="h-80 rounded-md border border-border bg-muted/40">
                  <pre className="p-3 text-xs whitespace-pre-wrap text-foreground">
                    {JSON.stringify(selected.rules, null, 2)}
                  </pre>
                </ScrollArea>
                {appliedWith.length > 0 && (
                  <Alert>
                    <CalendarDays />
                    <AlertTitle>Payroll also applies with this version</AlertTitle>
                    <AlertDescription>
                      <p>
                        Built-in standards, in force without a new version or approval. A version that sets the key
                        itself replaces them.
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4">
                        {appliedWith.map((standard) => (
                          <li key={standard.code}>
                            <code className="text-xs">
                              {Object.entries(standard.rules)
                                .map(([key, value]) => `"${key}": ${JSON.stringify(value)}`)
                                .join(", ")}
                            </code>{" "}
                            from {formatDay(standard.effective_from, true)}: {standard.title}. {standard.example}
                          </li>
                        ))}
                      </ul>
                    </AlertDescription>
                  </Alert>
                )}
                {!selected.is_approved && (
                  <RequireRole roles={ADMIN}>
                    {selected.caller_may_approve ? (
                      <Button onClick={() => setApproving(selected)}>
                        <BadgeCheck /> Approve this version
                      </Button>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        You entered this version, so someone else approves it.
                      </p>
                    )}
                  </RequireRole>
                )}
              </CardContent>
            </>
          ) : (
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Choose a version or a built-in standard to see its rules.
            </CardContent>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={approving !== null}
        onOpenChange={(open) => !open && setApproving(null)}
        title="Approve this rule set?"
        confirmLabel="I attest, approve"
        description={
          approving ? (
            <>
              You are attesting that every value in the{" "}
              {RULE_TYPE_LABEL[approving.rule_type] ?? approving.rule_type} rules for{" "}
              {approving.jurisdiction}, version {approving.version}, matches{" "}
              <strong>{approving.source_reference ?? "its cited source"}</strong> and applies from{" "}
              {formatDay(approving.effective_from, true)}. Payroll runs dated on or after that day
              will compute with it, and any earlier open version will be closed the day before.
              Your name and the time are recorded.
            </>
          ) : undefined
        }
        onConfirm={approve}
      />

      <div className="mt-6">
        <StatutoryUpdates onDrafted={refresh} />
      </div>
    </PageShell>
  );
}
