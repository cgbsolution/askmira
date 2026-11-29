"use client";

import type { ColumnDef } from "@tanstack/react-table";
import {
  Ban,
  Copy,
  Download,
  Eye,
  FileSignature,
  Loader2,
  MoreHorizontal,
  RotateCw,
  Send,
  Trash2,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable } from "@/components/common/data-table/DataTable";
import { FormField } from "@/components/common/FormField";
import { EmailListInput } from "@/components/onboarding/joining/EmailListInput";
import { LinkedCandidateSearch } from "@/components/onboarding/joining/LinkedCandidateSearch";
import { apiMessage } from "@/components/people/labels";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useApiQuery } from "@/hooks/useApiQuery";
import { del, downloadFile, get, post } from "@/lib/api";
import {
  JOINING_STATE,
  type JoiningPrefill,
  type JoiningRequest,
  type JoiningRequestDetail,
  type JoiningSent,
  type JoiningState,
  type JoiningTemplate,
} from "@/lib/types/joining";
import { formatDate } from "@/lib/utils";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const STATE_BADGE: Record<JoiningState, React.ComponentProps<typeof Badge>["variant"]> = {
  sent: "warning",
  expired: "muted",
  submitted: "success",
  added: "secondary",
  cancelled: "muted",
};

/**
 * Onboarding → Add employees → Joining forms.
 *
 * HR sends the joining form to a new joiner's email, with people copied on
 * the answers. The joiner fills it from the link without signing in; when it
 * comes back, "Add as joiner" opens the one-person form already filled.
 */
export function JoiningFormsPanel({ onAddAsJoiner }: { onAddAsJoiner: (prefill: JoiningPrefill) => void }) {
  const { tenant } = useAuth();
  const linked = Boolean(tenant?.linked_products?.interview);
  const templates = useApiQuery<JoiningTemplate[]>("/onboarding/joining-forms/templates");
  const requests = useApiQuery<JoiningRequest[]>("/onboarding/joining-forms");

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [candidateCode, setCandidateCode] = useState<string | null>(null);
  const [cc, setCc] = useState<string[]>([]);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [linkToShare, setLinkToShare] = useState<JoiningSent | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<JoiningRequest | null>(null);

  const active = useMemo(() => (templates.data ?? []).filter((t) => t.active), [templates.data]);
  const chosenTemplate =
    active.find((t) => t.id === templateId) ?? active.find((t) => t.is_default) ?? active[0] ?? null;

  const afterSend = (sent: JoiningSent, again = false) => {
    requests.reload();
    if (sent.emailed) {
      toast.success(`${again ? "Sent again" : "Joining form sent"} to ${sent.candidate_email}.`);
    } else {
      setLinkToShare(sent);
    }
  };

  const send = async () => {
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) {
      setEmailError("Enter the joiner's email address.");
      return;
    }
    if (!chosenTemplate) {
      toast.error("There is no joining form in use. Switch one on under Documents → Templates.");
      return;
    }
    setSending(true);
    try {
      const sent = await post<JoiningSent>("/onboarding/joining-forms", {
        template_id: chosenTemplate.id,
        candidate_email: address,
        candidate_name: name.trim() || null,
        candidate_code: candidateCode,
        cc_emails: cc,
      });
      setEmail("");
      setName("");
      setCandidateCode(null);
      setEmailError(null);
      afterSend(sent);
    } catch (caught) {
      const message = apiMessage(caught, "The joining form could not be sent.");
      if (/email/i.test(message)) setEmailError(message);
      else toast.error(message);
    } finally {
      setSending(false);
    }
  };

  const act = async (row: JoiningRequest, action: "resend" | "cancel" | "add") => {
    setBusyId(row.id);
    try {
      if (action === "resend") {
        afterSend(await post<JoiningSent>(`/onboarding/joining-forms/${row.id}/resend`), true);
      } else if (action === "cancel") {
        await post(`/onboarding/joining-forms/${row.id}/cancel`);
        toast.success("Withdrawn. The link no longer opens.");
        requests.reload();
      } else {
        onAddAsJoiner(await get<JoiningPrefill>(`/onboarding/joining-forms/${row.id}/prefill`));
      }
    } catch (caught) {
      toast.error(apiMessage(caught, "That did not work."));
      requests.reload();
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await del(`/onboarding/joining-forms/${toDelete.id}`);
      toast.success("Deleted, with its answers and documents.");
      requests.reload();
    } catch (caught) {
      toast.error(apiMessage(caught, "The joining form could not be deleted."));
    }
  };

  const columns: ColumnDef<JoiningRequest>[] = [
    {
      accessorKey: "candidate_email",
      header: "Joiner",
      meta: { cellClassName: "font-medium text-foreground" },
      cell: ({ row }) => (
        <>
          {row.original.candidate_name ?? row.original.candidate_email}
          <div className="text-xs font-normal text-muted-foreground">
            {[row.original.candidate_name ? row.original.candidate_email : null, row.original.candidate_code]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </>
      ),
    },
    { accessorKey: "form_name", header: "Form" },
    {
      accessorKey: "state",
      header: "Status",
      cell: ({ row }) => (
        <div className="grid gap-0.5">
          <Badge variant={STATE_BADGE[row.original.state]}>{JOINING_STATE[row.original.state]}</Badge>
          {row.original.state === "added" && row.original.employee_id && (
            <Link href={`/people/${row.original.employee_id}`} className="text-xs text-primary underline">
              {row.original.employee_code ?? "Open record"}
            </Link>
          )}
        </div>
      ),
    },
    {
      accessorKey: "sent_at",
      header: "Sent",
      cell: ({ row }) => (
        <>
          {formatDate(row.original.sent_at)}
          <div className="text-xs text-muted-foreground">
            {row.original.send_count > 1 ? `${row.original.send_count} times · ` : ""}
            {row.original.sent_by ?? ""}
          </div>
        </>
      ),
    },
    {
      accessorKey: "submitted_at",
      header: "Sent back",
      cell: ({ row }) =>
        row.original.submitted_at ? (
          <>
            {formatDate(row.original.submitted_at)}
            {row.original.document_count > 0 && (
              <div className="text-xs text-muted-foreground">
                {row.original.document_count} document{row.original.document_count === 1 ? "" : "s"}
              </div>
            )}
          </>
        ) : row.original.state === "sent" ? (
          <span className="text-xs text-muted-foreground">Link open until {formatDate(row.original.expires_at)}</span>
        ) : (
          "—"
        ),
    },
    {
      id: "actions",
      header: "Actions",
      enableHiding: false,
      meta: { className: "text-right", text: false },
      cell: ({ row }) => {
        const r = row.original;
        const busy = busyId === r.id;
        return (
          <div className="flex items-center justify-end gap-2">
            {r.state === "submitted" && (
              <Button size="sm" disabled={busy} onClick={() => void act(r, "add")}>
                {busy ? <Loader2 className="animate-spin" /> : <UserPlus />} Add as joiner
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`More for ${r.candidate_email}`} disabled={busy}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {(r.state === "submitted" || r.state === "added") && (
                  <DropdownMenuItem onClick={() => setViewing(r.id)}>
                    <Eye /> View answers
                  </DropdownMenuItem>
                )}
                {(r.state === "sent" || r.state === "expired") && (
                  <DropdownMenuItem onClick={() => void act(r, "resend")}>
                    <RotateCw /> Send again
                  </DropdownMenuItem>
                )}
                {(r.state === "sent" || r.state === "expired" || r.state === "submitted") && (
                  <DropdownMenuItem onClick={() => void act(r, "cancel")}>
                    <Ban /> Withdraw
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setToDelete(r)}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card tier="tier2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSignature className="size-4 text-brand-600" /> Send a joining form
          </CardTitle>
          <CardDescription>
            They get a link by email and fill in their details and documents without signing in. When they
            send it back, the people you copy get the answers by email, and you add them here in one click.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {linked && (
            <FormField
              htmlFor="joining-candidate"
              label="Candidate in AnytimeHire"
              optional
              hint="Search by Candidate ID, name or email to fill in their email and name."
            >
              <LinkedCandidateSearch
                id="joining-candidate"
                onPick={(candidate) => {
                  setEmail(candidate.email);
                  setName(candidate.name);
                  setCandidateCode(candidate.candidate_id);
                  setEmailError(null);
                }}
              />
            </FormField>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField htmlFor="joining-email" label="Joiner's email" required error={emailError}>
              <Input
                id="joining-email"
                type="email"
                value={email}
                maxLength={320}
                aria-invalid={Boolean(emailError)}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setEmailError(null);
                  setCandidateCode(null);
                }}
              />
            </FormField>
            <FormField htmlFor="joining-name" label="Their name" optional hint="Used in the email's greeting.">
              <Input
                id="joining-name"
                value={name}
                maxLength={255}
                onChange={(event) => setName(event.target.value)}
              />
            </FormField>
            <FormField htmlFor="joining-template" label="Form" hint="Edit forms under Documents → Templates.">
              {templates.isLoading ? (
                <Skeleton className="h-11 w-full" />
              ) : (
                <Select value={chosenTemplate?.id ?? ""} onValueChange={setTemplateId}>
                  <SelectTrigger id="joining-template" className="w-full">
                    <SelectValue placeholder="No joining form in use" />
                  </SelectTrigger>
                  <SelectContent>
                    {active.map((template) => (
                      <SelectItem key={template.id} value={template.id}>
                        {template.name}
                        {template.is_default ? " (default)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <FormField
              htmlFor="joining-cc"
              label="CC — who else gets the answers"
              optional
              hint="You get them too. Press Enter after each address."
            >
              <EmailListInput id="joining-cc" value={cc} onChange={setCc} />
            </FormField>
          </div>
          <div className="flex justify-end">
            <Button variant="accent" disabled={sending} onClick={() => void send()}>
              {sending ? <Loader2 className="animate-spin" /> : <Send />}
              Send joining form
            </Button>
          </div>
        </CardContent>
      </Card>

      <DataTable
        title="Joining forms sent"
        description="Sent back forms wait here until you add the person."
        columns={columns}
        data={requests.data ?? []}
        getRowId={(row) => row.id}
        noun="forms"
        exportName={false}
        searchPlaceholder="Search by name, email or Candidate ID"
        isLoading={requests.isLoading}
        error={requests.error?.detail}
        onRetry={requests.reload}
        empty={{
          icon: FileSignature,
          title: "No joining forms sent yet",
          description: "Send one above: the joiner fills it in from the email, no login needed.",
        }}
      />

      <AnswersSheet requestId={viewing} onClose={() => setViewing(null)} />

      <Dialog open={linkToShare !== null} onOpenChange={(open) => !open && setLinkToShare(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>The email could not go</DialogTitle>
            <DialogDescription>
              Email is not set up for this workspace yet, so send {linkToShare?.candidate_email} this link
              yourself. It works for 14 days and opens without a login.
            </DialogDescription>
          </DialogHeader>
          {linkToShare?.link ? (
            <code className="rounded-md bg-muted px-2 py-1.5 font-mono text-xs break-all text-foreground">
              {linkToShare.link}
            </code>
          ) : (
            <Alert>
              <AlertTitle>No portal address</AlertTitle>
              <AlertDescription>Ask your administrator to set the portal&apos;s web address.</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            {linkToShare?.link && (
              <Button
                onClick={() => {
                  void navigator.clipboard
                    .writeText(linkToShare.link ?? "")
                    .then(() => toast.success("Link copied."))
                    .catch(() => toast.error("Could not copy. Select the link and copy it."));
                }}
              >
                <Copy /> Copy link
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this joining form?"
        description={
          toDelete?.state === "added"
            ? "The record made from it keeps everything it was given. Only this form goes."
            : "Its answers and documents are deleted, and the link stops working. This cannot be undone."
        }
        confirmLabel="Delete"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}

/** Every answer of a form sent back, by section, with its documents. */
function AnswersSheet({ requestId, onClose }: { requestId: string | null; onClose: () => void }) {
  const detail = useApiQuery<JoiningRequestDetail>(requestId ? `/onboarding/joining-forms/${requestId}` : null);
  const data = detail.data;
  const sections = useMemo(() => {
    const groups: { section: string; answers: JoiningRequestDetail["answers"] }[] = [];
    for (const answer of data?.answers ?? []) {
      if (answer.value === null && answer.files.length === 0) continue;
      const last = groups[groups.length - 1];
      if (last && last.section === answer.section) last.answers.push(answer);
      else groups.push({ section: answer.section, answers: [answer] });
    }
    return groups;
  }, [data]);

  return (
    <Sheet open={requestId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{data?.candidate_name ?? data?.candidate_email ?? "Joining form"}</SheetTitle>
          <SheetDescription>
            {data
              ? `${data.form_name} · sent back ${data.submitted_at ? formatDate(data.submitted_at) : "—"}`
              : "Loading…"}
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-6 px-4 pb-6">
          {detail.isLoading && <Skeleton className="h-64 w-full" />}
          {detail.error && <p className="text-sm text-destructive">{detail.error.detail}</p>}
          {data?.state === "added" && (
            <Alert>
              <AlertDescription>
                Added as {data.employee_code ?? "an employee"}. Their documents moved to their record&apos;s
                Documents.
              </AlertDescription>
            </Alert>
          )}
          {sections.map((group) => (
            <section key={group.section} className="grid gap-2">
              <h3 className="border-b pb-1 text-sm font-semibold">{group.section}</h3>
              <dl className="grid gap-2">
                {group.answers.map((answer) => (
                  <div key={answer.key} className="grid gap-0.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-3">
                    <dt className="text-xs text-muted-foreground">{answer.type === "consent" ? "Declaration" : answer.label}</dt>
                    <dd className="text-sm break-words">
                      {answer.files.length > 0 ? (
                        <div className="grid gap-1">
                          {answer.files.map((file) => (
                            <Button
                              key={file.index}
                              variant="outline"
                              size="sm"
                              className="w-fit max-w-full justify-start"
                              onClick={() =>
                                void downloadFile(
                                  `/onboarding/joining-forms/${data?.id}/files/${answer.key}/${file.index}`,
                                  file.file_name,
                                ).catch(() => toast.error("The document could not be downloaded."))
                              }
                            >
                              <Download /> <span className="truncate">{file.file_name}</span>
                            </Button>
                          ))}
                        </div>
                      ) : (
                        answer.value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
