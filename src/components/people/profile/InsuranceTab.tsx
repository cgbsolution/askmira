"use client";

import { Download, Eye, HeartPulse, IdCard, Paperclip, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import React, { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { Money } from "@/components/common/Money";
import { DocumentViewerDialog } from "@/components/docs/DocumentViewerDialog";
import { apiMessage, personName } from "@/components/people/labels";
import { EsicNumberDialog, InsuranceCardDialog } from "@/components/people/profile/InsuranceDialogs";
import { RELATIONSHIP } from "@/components/people/profile/labels";
import { DetailItem } from "@/components/people/StatusBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useApiQuery } from "@/hooks/useApiQuery";
import { del, downloadFile } from "@/lib/api";
import type { EmployeeProfile, EmployeeRecord, InsuranceCard } from "@/lib/types/people";
import { sizeLabel } from "@/lib/uploads";
import { formatDay } from "@/lib/utils";

function fileNote(card: InsuranceCard): string {
  const type = card.file_mime_type === "application/pdf" ? "PDF" : "Picture";
  return card.file_size_bytes ? `${type}, ${sizeLabel(card.file_size_bytes)}` : type;
}

function validity(card: InsuranceCard): string | null {
  if (card.valid_from && card.valid_until) {
    return `${formatDay(card.valid_from, true)} to ${formatDay(card.valid_until, true)}`;
  }
  if (card.valid_until) return `Until ${formatDay(card.valid_until, true)}`;
  if (card.valid_from) return `From ${formatDay(card.valid_from, true)}`;
  return null;
}

/**
 * The ESIC number and the insurance cards, on one tab of the profile.
 *
 * HR and admins fill everything in (`canEdit`); the person reads it and opens
 * or downloads their cards. The server enforces the same split. There is one
 * ESIC number, the one payroll uses, so an ESIC card shows it rather than
 * holding a number of its own.
 */
export function InsuranceTab({
  employee,
  profile,
  isSelf,
  canEdit,
  onProfileSaved,
}: {
  employee: EmployeeRecord;
  profile: EmployeeProfile;
  isSelf: boolean;
  canEdit: boolean;
  onProfileSaved: (profile: EmployeeProfile) => void;
}) {
  const base = `/employees/${employee.id}/insurance-cards`;
  const cards = useApiQuery<InsuranceCard[]>(base);
  const [editingNumber, setEditingNumber] = useState(false);
  const [editing, setEditing] = useState<InsuranceCard | "new" | null>(null);
  const [viewing, setViewing] = useState<InsuranceCard | null>(null);
  const [deleting, setDeleting] = useState<InsuranceCard | null>(null);

  const name = personName(employee);
  const esicNumber = profile.statutory.esi_number;

  const titleOf = (card: InsuranceCard) =>
    [card.kind_label, card.insurer, card.member_name].filter(Boolean).join(" · ");

  const covers = (card: InsuranceCard) => {
    if (!card.member_name) return isSelf ? "You" : name;
    const member = profile.family_members.find((person) => person.name === card.member_name);
    return member ? `${card.member_name} (${RELATIONSHIP[member.relationship]})` : card.member_name;
  };

  const download = async (card: InsuranceCard) => {
    try {
      await downloadFile(`${base}/${card.id}/file`, titleOf(card));
    } catch (caught) {
      toast.error(apiMessage(caught, "The card could not be downloaded."));
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await del(`${base}/${deleting.id}`);
      toast.success(`${deleting.kind_label} deleted`);
      cards.reload();
    } catch (caught) {
      toast.error(apiMessage(caught, "The card could not be deleted."));
      throw caught;
    }
  };

  const rows = cards.data ?? [];

  return (
    <>
      <Card tier="tier1" className="min-w-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <IdCard className="size-4 text-brand-600" /> ESIC
          </CardTitle>
          <CardDescription>
            {canEdit
              ? "Payroll and the ESIC return use this number. The employee sees it and cannot change it."
              : "Filled in by HR. Ask them if it is missing or wrong."}
          </CardDescription>
          {canEdit && (
            <CardAction>
              <Button
                size="sm"
                variant="outline"
                aria-label="Edit the ESIC number"
                onClick={() => setEditingNumber(true)}
              >
                <Pencil /> Edit
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          <DetailItem label="ESIC number">
            {esicNumber ? (
              <span className="font-mono">{esicNumber}</span>
            ) : (
              <span className="font-normal text-muted-foreground">Not recorded</span>
            )}
          </DetailItem>
        </CardContent>
      </Card>

      <Card tier="tier1" className="min-w-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HeartPulse className="size-4 text-brand-600" /> Insurance cards
          </CardTitle>
          <CardDescription>
            {canEdit
              ? "Seen only by this person and HR. Only HR and admins add or change them."
              : "Filled in by HR. Open a card here, or download it to keep a copy."}
          </CardDescription>
          {canEdit && (
            <CardAction>
              <Button size="sm" onClick={() => setEditing("new")}>
                <Plus /> Add card
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          {cards.error ? (
            <ErrorState message={cards.error.detail} onRetry={cards.reload} />
          ) : !cards.data ? (
            <Skeleton className="h-40 w-full" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No insurance cards yet"
              description={
                canEdit
                  ? "Add the ESIC card, or the card of a health, accident or life policy."
                  : "HR adds your ESIC and insurance cards here."
              }
              className="py-6"
            />
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {rows.map((card) => (
                <li key={card.id} className="flex min-w-0 flex-col gap-4 rounded-lg border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                        {card.kind_label}
                        {card.is_expired && <Badge variant="destructive">Expired</Badge>}
                      </p>
                      {card.insurer && (
                        <p className="text-sm break-words text-muted-foreground">{card.insurer}</p>
                      )}
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 gap-1">
                        <IconAction tip="Edit card" label={`Edit ${titleOf(card)}`} onClick={() => setEditing(card)}>
                          <Pencil />
                        </IconAction>
                        <IconAction
                          tip="Delete card"
                          label={`Delete ${titleOf(card)}`}
                          destructive
                          onClick={() => setDeleting(card)}
                        >
                          <Trash2 />
                        </IconAction>
                      </div>
                    )}
                  </div>

                  <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                    <Fact label="Covers">{covers(card)}</Fact>
                    {card.kind === "esic" ? (
                      <Fact label="ESIC number" mono>
                        {esicNumber}
                      </Fact>
                    ) : (
                      <>
                        <Fact label="Card number" mono>
                          {card.card_number}
                        </Fact>
                        <Fact label="Policy number" mono>
                          {card.policy_number}
                        </Fact>
                        <Fact label="Sum insured">
                          {card.sum_insured ? <Money value={card.sum_insured} /> : null}
                        </Fact>
                      </>
                    )}
                    {/* An ESIC card usually carries no dates. */}
                    {(card.kind !== "esic" || validity(card)) && <Fact label="Valid">{validity(card)}</Fact>}
                  </dl>
                  {card.remarks && (
                    <p className="text-sm break-words whitespace-pre-line text-muted-foreground">{card.remarks}</p>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    {card.has_file ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`View ${titleOf(card)}`}
                          onClick={() => setViewing(card)}
                        >
                          <Eye /> View
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Download ${titleOf(card)}`}
                          onClick={() => void download(card)}
                        >
                          <Download /> Download
                        </Button>
                        <span className="text-xs text-muted-foreground">{fileNote(card)}</span>
                      </>
                    ) : (
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Paperclip className="size-3.5" aria-hidden /> No card attached
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canEdit && (
        <>
          <EsicNumberDialog
            open={editingNumber}
            onOpenChange={setEditingNumber}
            employee={employee}
            current={esicNumber}
            onSaved={onProfileSaved}
          />
          <InsuranceCardDialog
            open={editing !== null}
            onOpenChange={(open) => !open && setEditing(null)}
            card={editing === "new" ? null : editing}
            employee={employee}
            esicNumber={esicNumber}
            family={profile.family_members}
            onSaved={cards.reload}
          />
          <ConfirmDialog
            open={deleting !== null}
            onOpenChange={(open) => !open && setDeleting(null)}
            title="Delete this card?"
            description={
              deleting
                ? `${titleOf(deleting)} ${deleting.has_file ? "and its attached file are" : "is"} removed from ${name}'s record. This cannot be undone.`
                : undefined
            }
            confirmLabel="Delete"
            destructive
            onConfirm={remove}
          />
        </>
      )}
      <DocumentViewerDialog
        document={
          viewing ? { id: viewing.id, title: titleOf(viewing), path: `${base}/${viewing.id}/file` } : null
        }
        onOpenChange={(open) => !open && setViewing(null)}
        onDownload={() => viewing && void download(viewing)}
      />
    </>
  );
}

/** One labelled value on a card. It wraps: a long policy number must stay readable. */
function Fact({ label, mono = false, children }: { label: string; mono?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono && children ? "mt-0.5 font-mono text-sm font-medium break-all" : "mt-0.5 text-sm font-medium break-words"}>
        {children || "—"}
      </dd>
    </div>
  );
}

function IconAction({
  tip,
  label,
  destructive = false,
  onClick,
  children,
}: {
  tip: string;
  label: string;
  destructive?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className={destructive ? "text-destructive hover:text-destructive" : undefined}
          aria-label={label}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}
