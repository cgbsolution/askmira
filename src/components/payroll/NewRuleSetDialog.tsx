"use client";

import { Copy, Loader2, Plus } from "lucide-react";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common/FormField";
import {
  apiMessage,
  RULE_TYPE_LABEL,
  STANDARD_PF_CEILING_PRORATION,
  STANDARD_PF_CHARGES,
  STANDARD_PRORATION,
} from "@/components/payroll/labels";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { get, post } from "@/lib/api";
import type { RuleSet, RuleSetInput, RuleType } from "@/lib/types/payroll";
import { DatePicker } from "@/components/common/DatePicker";

const STATE_TYPES: RuleType[] = ["professional_tax", "labour_welfare_fund"];

/**
 * Where a type has no version yet, what "Start from" fills in. Pay pro-rating
 * starts from the standard payroll already applies: the wage types a short
 * month pays its share of, rounded as the salary structure rounds (whole
 * rupees), as a hand-made register does.
 */
const STARTING_POINT: Partial<Record<RuleType, Record<string, unknown>>> = {
  proration: {
    pro_rate_codes: [...STANDARD_PRORATION.rules.pro_rate_codes],
    rounding: STANDARD_PRORATION.rules.rounding,
  },
};

const TYPE_HINT: Partial<Record<RuleType, string>> = {
  proration:
    "Only to change the standard, which applies from 1 Nov 2026 with no version. " +
    "pro_rate_codes: the wage types pro-rated for unpaid days from this date, whatever each salary saved; " +
    "an empty list with paise rounding turns the standard off. " +
    "rounding: structure (to the salary structure's rounding, usually whole rupees) or paise. " +
    "Months before this date are recomputed exactly as they were paid.",
  pf:
    `${STANDARD_PF_CEILING_PRORATION.key}: a part month caps PF at its share of wage_ceiling ` +
    "(20 of 30 days of 25,000 is 16,666.67: PF 2,000, employer 2,167); left out, that is the " +
    "standard from 1 Nov 2026; false keeps the full ceiling. statutory_wage_ceiling, if given, " +
    "is never pro-rated below. " +
    `${STANDARD_PF_CHARGES.key}: the admin + EDLI charges on top of employer_rate, in %; ` +
    `left out, payroll adds the standard ${STANDARD_PF_CHARGES.rate}% from 1 Nov 2026 (12% + 1% = 13%); ` +
    "0 adds nothing. The PF return files employer_rate alone.",
};

/** The JSON object in the box, or null while it is not one. */
function parseRules(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Enter a new effective-dated version exactly as the SME supplied it. The
 * rules are pasted as JSON; the API checks the keys each engine needs and
 * nothing about the values.
 */
export function NewRuleSetDialog({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [ruleType, setRuleType] = useState<RuleType>("pf");
  const [jurisdiction, setJurisdiction] = useState("IN");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [rulesText, setRulesText] = useState("");
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);

  const isState = STATE_TYPES.includes(ruleType);
  const parsed = useMemo(() => parseRules(rulesText), [rulesText]);

  // The PF part-month switch edits the JSON in the box, so the two never disagree.
  // Left out, the ceiling is pro-rated (the standard from 1 Nov 2026), so the
  // switch shows on and writes the choice explicitly either way.
  const prorateCeiling = parsed?.[STANDARD_PF_CEILING_PRORATION.key];
  const setProrateCeiling = (on: boolean) => {
    if (!parsed) return;
    setRulesText(JSON.stringify({ ...parsed, [STANDARD_PF_CEILING_PRORATION.key]: on }, null, 2));
  };

  // Most changes are a tweak of the version in force: start from its rules rather
  // than typing the JSON again.
  const copyCurrent = async () => {
    setCopying(true);
    setError(null);
    try {
      const params = new URLSearchParams({ rule_type: ruleType, jurisdiction });
      const rows = await get<RuleSet[]>(`/payroll/rule-sets?${params}`);
      const latest = [...rows].sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
      if (!latest) {
        const start = STARTING_POINT[ruleType];
        if (start) {
          setRulesText(JSON.stringify(start, null, 2));
          return;
        }
        setError(`There is no ${RULE_TYPE_LABEL[ruleType] ?? ruleType} version for ${jurisdiction} yet to start from.`);
        return;
      }
      setRulesText(JSON.stringify(latest.rules, null, 2));
    } catch (caught) {
      setError(apiMessage(caught, "Could not read the version in force."));
    } finally {
      setCopying(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!effectiveFrom) return setError("Give the date this version applies from.");
    if (!/^[A-Z]{2,8}$/.test(jurisdiction)) {
      return setError("Jurisdiction is IN, or a state code such as KA.");
    }
    if (source.trim().length < 3) {
      return setError("Cite the source — a notification, circular or gazette reference.");
    }
    let rules: unknown;
    try {
      rules = JSON.parse(rulesText);
    } catch {
      return setError("The rules are not valid JSON.");
    }
    if (!rules || typeof rules !== "object" || Array.isArray(rules) || !Object.keys(rules).length) {
      return setError("The rules must be a JSON object with at least one key.");
    }
    setSaving(true);
    setError(null);
    try {
      const body: RuleSetInput = {
        rule_type: ruleType,
        jurisdiction,
        effective_from: effectiveFrom,
        rules: rules as Record<string, unknown>,
        source_reference: source.trim(),
        notes: notes.trim() || null,
      };
      await post<RuleSet>("/payroll/rule-sets", body);
      toast.success("Version entered. It needs another admin's approval before payroll uses it.");
      setOpen(false);
      setRulesText("");
      setSource("");
      setNotes("");
      onCreated();
    } catch (caught) {
      setError(apiMessage(caught, "Could not enter this version."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && setOpen(next)}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> New version
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={(event) => void submit(event)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Enter a rule set version</DialogTitle>
            <DialogDescription>
              An existing version is never edited. A change is a new version with its own
              effective date.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <FormField htmlFor="rs-type" label="Rule type">
              <Select
                value={ruleType}
                onValueChange={(next) => {
                  const value = next as RuleType;
                  setRuleType(value);
                  if (!STATE_TYPES.includes(value)) setJurisdiction("IN");
                }}
              >
                <SelectTrigger id="rs-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(RULE_TYPE_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField
              htmlFor="rs-jurisdiction"
              label="Jurisdiction"
              hint={isState ? "The state code, e.g. KA" : "IN for national rules"}
            >
              <Input
                id="rs-jurisdiction"
                value={jurisdiction}
                onChange={(event) => setJurisdiction(event.target.value.toUpperCase())}
                maxLength={8}
              />
            </FormField>
          </div>
          <FormField htmlFor="rs-from" label="Effective from">
            <DatePicker
              id="rs-from"
              value={effectiveFrom}
              onChange={setEffectiveFrom}
            />
          </FormField>
          <FormField htmlFor="rs-source" label="Source" hint="Notification, circular or gazette reference.">
            <Input id="rs-source" value={source} onChange={(event) => setSource(event.target.value)} />
          </FormField>
          <FormField htmlFor="rs-rules" label="Rules (JSON)" hint={TYPE_HINT[ruleType]}>
            <div>
              <Button type="button" variant="outline" size="sm" disabled={copying} onClick={() => void copyCurrent()}>
                {copying ? <Loader2 className="animate-spin" /> : <Copy />} Start from the current version
              </Button>
            </div>
            <Textarea
              id="rs-rules"
              className="min-h-40 text-xs"
              value={rulesText}
              onChange={(event) => setRulesText(event.target.value)}
              spellCheck={false}
            />
            {ruleType === "pf" && (
              <div className="flex items-center justify-between gap-4 rounded-md border p-3">
                <div className="grid gap-0.5">
                  <Label htmlFor="rs-prorate-ceiling">Pro-rate the wage ceiling in a part month</Label>
                  <p className="text-xs text-muted-foreground">
                    {!parsed
                      ? "Enter or start from the rules first; this edits them."
                      : prorateCeiling === undefined
                        ? "On by default from 1 Nov 2026: 20 of 30 days caps PF at 16,666.67 of 25,000."
                        : `Sets ${STANDARD_PF_CEILING_PRORATION.key} to ${String(prorateCeiling)} in the rules above.`}
                  </p>
                </div>
                <Switch
                  id="rs-prorate-ceiling"
                  checked={!!parsed && prorateCeiling !== false}
                  disabled={!parsed}
                  onCheckedChange={setProrateCeiling}
                />
              </div>
            )}
          </FormField>
          <FormField htmlFor="rs-notes" label="Notes" optional>
            <Textarea id="rs-notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </FormField>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Enter version
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
