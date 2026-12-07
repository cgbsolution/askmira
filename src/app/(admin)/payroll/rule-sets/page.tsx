"use client";

import { BadgeCheck, CalendarDays, FileJson, ShieldAlert } from "lucide-react";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataPanel } from "@/components/common/DataPanel";
import { PageShell } from "@/components/common/PageShell";
import { RequireRole } from "@/components/common/RequireRole";
import {
  apiMessage,
  formatMoment,
  RULE_TYPE_LABEL,
  STANDARD_PF_CEILING_PRORATION,
  STANDARD_PF_CHARGES,
  STANDARD_PRORATION,
} from "@/components/payroll/labels";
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
import type { RuleSet } from "@/lib/types/payroll";
import { formatDay } from "@/lib/utils";

/**
 * Statutory rule sets and the Compliance SME's sign-off.
 *
 * Read-only rules: a correction is a new effective-dated version, never an
 * edit. Nothing here is seeded — every version on screen was entered by a
 * person, and payroll refuses any that has not been approved.
 */
export default function RuleSetsPage() {
  const { data, error, isLoading, reload } = useApiQuery<RuleSet[]>("/payroll/rule-sets");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [approving, setApproving] = useState<RuleSet | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, RuleSet[]>();
    for (const row of data ?? []) {
      const key = `${row.rule_type}|${row.jurisdiction}`;
      map.set(key, [...(map.get(key) ?? []), row]);
    }
    return [...map.entries()];
  }, [data]);

  const selected = (data ?? []).find((row) => row.id === selectedId) ?? null;
  // What payroll adds to the PF version on screen from the standards' dates,
  // where the version does not set the key itself: shown beside its own rules.
  const pfStandards: { key: string; value: string; from: string; meaning: string }[] = [];
  if (
    selected?.rule_type === "pf" &&
    (!selected.effective_to || selected.effective_to >= STANDARD_PF_CHARGES.from)
  ) {
    const own = selected.rules ?? {};
    if (!(STANDARD_PF_CHARGES.key in own))
      pfStandards.push({
        key: STANDARD_PF_CHARGES.key,
        value: STANDARD_PF_CHARGES.rate,
        from: STANDARD_PF_CHARGES.from,
        meaning: "employer PF is 12% + 1% admin and EDLI = 13%, so ₹3,250 at a ₹25,000 ceiling",
      });
    if (!(STANDARD_PF_CEILING_PRORATION.key in own))
      pfStandards.push({
        key: STANDARD_PF_CEILING_PRORATION.key,
        value: "true",
        from: STANDARD_PF_CEILING_PRORATION.from,
        meaning: "a part month caps PF at its share of the ceiling, so 20 of 30 days pays ₹2,000 and ₹2,167",
      });
  }
  // With no pay pro-rating version of its own, the workspace is on the standard.
  const onStandardProration = !!data && !data.some((row) => row.rule_type === "proration");
  // With no PF version naming its own charges, payroll adds the standard 1%.
  const onStandardPfCharges =
    !!data && !data.some((row) => row.rule_type === "pf" && STANDARD_PF_CHARGES.key in (row.rules ?? {}));
  const onStandardPfCeiling =
    !!data &&
    !data.some((row) => row.rule_type === "pf" && STANDARD_PF_CEILING_PRORATION.key in (row.rules ?? {}));

  const approve = async () => {
    if (!approving) return;
    try {
      await post<RuleSet>(`/payroll/rule-sets/${approving.id}/approve`, { attest: true });
      toast.success("Rule set approved.");
      reload();
    } catch (caught) {
      toast.error(apiMessage(caught, "Could not approve this rule set."));
      throw caught;
    }
  };

  return (
    <PageShell
      title="Rule sets"
      description="Versioned statutory rules, effective-dated by jurisdiction. Payroll computes only against approved versions."
      actions={
        <RequireRole roles={ADMIN}>
          <NewRuleSetDialog onCreated={reload} />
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

      {onStandardProration && (
        <Alert>
          <CalendarDays />
          <AlertTitle>Pay pro-rating: the standard is in force</AlertTitle>
          <AlertDescription>
            From {formatDay(STANDARD_PRORATION.from, true)}, a short month pays bonus, gratuity,
            their provisions and typed PF/ESIC their share for the days paid, whatever each salary
            saved, and rounds pro-rated pay as the salary structure rounds (usually whole rupees).
            Earlier months compute as they were paid. To change it, enter a Pay pro-rating version.
          </AlertDescription>
        </Alert>
      )}

      {onStandardPfCharges && (
        <Alert>
          <CalendarDays />
          <AlertTitle>Employer PF: 13% with the admin and EDLI charges</AlertTitle>
          <AlertDescription>
            From {formatDay(STANDARD_PF_CHARGES.from, true)}, employer PF on payslips and the salary
            register is the PF version&apos;s employer rate plus {STANDARD_PF_CHARGES.rate}% admin and
            EDLI charges on the same PF wages: 12% + 1% = 13%, so ₹3,250 at a ₹25,000 ceiling. The PF
            return (ECR) still files the 12% contribution alone. To change it, enter a PF version with{" "}
            {STANDARD_PF_CHARGES.key} (0 adds nothing).
          </AlertDescription>
        </Alert>
      )}

      {onStandardPfCeiling && (
        <Alert>
          <CalendarDays />
          <AlertTitle>PF in a part month: the ceiling is pro-rated for the days paid</AlertTitle>
          <AlertDescription>
            From {formatDay(STANDARD_PF_CEILING_PRORATION.from, true)}, someone paid for part of the
            month has PF on their share of the PF ceiling: 20 of 30 days of ₹25,000 is ₹16,666.67, so
            PF is ₹2,000 and employer PF ₹2,167 instead of ₹3,000 and ₹3,250. Payslips, the salary
            register and the PF return (ECR) all use it. To keep the full ceiling, enter a PF version
            with {STANDARD_PF_CEILING_PRORATION.key}: false; to never go below a floor, add
            statutory_wage_ceiling.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <DataPanel
          title="Versions"
          isLoading={isLoading && !data}
          error={error?.detail}
          onRetry={reload}
          isEmpty={groups.length === 0}
          empty={{
            icon: FileJson,
            title: "No rule sets entered",
            description:
              "Payroll cannot compute until PF and income tax rules — and each state's Professional Tax — are entered and approved.",
          }}
        >
          <div className="divide-y divide-border">
            {groups.map(([key, versions]) => (
              <div key={key} className="px-5 py-3">
                <p className="text-sm font-semibold text-foreground">
                  {RULE_TYPE_LABEL[versions[0].rule_type] ?? versions[0].rule_type} ·{" "}
                  {versions[0].jurisdiction}
                </p>
                <ul className="mt-2 space-y-1.5">
                  {versions.map((row) => (
                    <li key={row.id}>
                      <Button
                        variant={selectedId === row.id ? "secondary" : "ghost"}
                        className="h-auto w-full justify-between gap-3 px-3 py-2 text-left"
                        onClick={() => setSelectedId(row.id)}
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
            ))}
          </div>
        </DataPanel>

        <Card tier="tier1" className="h-fit">
          {selected ? (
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
                {pfStandards.length > 0 && (
                  <Alert>
                    <CalendarDays />
                    <AlertTitle>Payroll also applies with this version</AlertTitle>
                    <AlertDescription>
                      <p>
                        Built-in standards, in force without a new version or approval. A version that sets the key
                        itself replaces them.
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4">
                        {pfStandards.map((item) => (
                          <li key={item.key}>
                            <code className="text-xs">
                              &quot;{item.key}&quot;: {item.value}
                            </code>{" "}
                            from {formatDay(item.from, true)}: {item.meaning}.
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
              Choose a version to see its rules.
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
        <StatutoryUpdates onDrafted={reload} />
      </div>
    </PageShell>
  );
}
