"use client";

import {
  AlertTriangle,
  Check,
  CircleDot,
  Loader2,
  Mail,
  MailWarning,
  MessageSquare,
  Paperclip,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import React, { useState } from "react";
import { toast } from "sonner";

import { errorDetail, formatBytes } from "@/components/helpdesk/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { downloadFile, post } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/utils";

import type { HelpdeskTicketPage, TicketEmail, TicketEmails } from "./types";

const ACTIVITY_LABEL: Record<string, string> = {
  acquired: "Picked up",
  reassigned: "Reassigned",
  hold: "Put on hold",
  reopened: "Reopened",
  closed: "Closed",
  sla_response_breach: "Not picked up in time",
  sla_resolution_breach: "Not resolved in time",
};

type Tone = "default" | "success" | "warning";

interface Entry {
  key: string;
  at: string;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  support?: boolean;
  body?: React.ReactNode;
}

/** Everything on the ticket in the order it happened: raised, messages, emails, changes, done. */
function entriesOf(
  page: HelpdeskTicketPage,
  mail: TicketEmails | null,
  onMail: (state: TicketEmails) => void,
): Entry[] {
  const { ticket } = page;
  const entries: Entry[] = [
    {
      key: "raised",
      at: ticket.created_at,
      icon: Ticket,
      tone: "default",
      title: `Raised by ${ticket.requester}`,
      body: (
        <>
          <Said>{ticket.description || ticket.subject}</Said>
          {ticket.attachments.length > 0 ? (
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Paperclip className="size-3.5" />
              {ticket.attachments.map((file) => file.name).join(", ")} — open them in {page.source}
            </p>
          ) : null}
        </>
      ),
    },
  ];
  page.activity.forEach((item, index) => {
    // The ticket itself is the first entry already.
    if (item.action === "created") return;
    const label = ACTIVITY_LABEL[item.action] ?? item.action.replace(/_/g, " ");
    entries.push({
      key: `activity-${index}`,
      at: item.at,
      icon: item.action.startsWith("sla_") ? AlertTriangle : CircleDot,
      tone: item.action.startsWith("sla_") ? "warning" : "default",
      title: item.by ? `${label} by ${item.by}` : label,
    });
  });
  const emailed = new Set(mail?.emails.map((email) => email.helpdesk_message_id));
  for (const message of page.messages) {
    if (emailed.has(message.id)) continue;
    entries.push({
      key: `message-${message.id}`,
      at: message.at,
      icon: MessageSquare,
      tone: "default",
      title: message.from,
      support: message.side === "support",
      body: <Said>{message.text}</Said>,
    });
  }
  for (const email of mail?.emails ?? []) {
    entries.push({
      key: `email-${email.id}`,
      at: email.at,
      icon: Mail,
      tone: "default",
      title: `${email.by ?? "Someone"} to ${email.to}`,
      body: <Email ticketId={ticket.id} email={email} onChange={onMail} />,
    });
  }
  if (mail?.done) {
    entries.push({
      key: "done",
      at: mail.done.at,
      icon: Check,
      tone: "success",
      title: mail.done.by ? `Task marked done by ${mail.done.by}` : "Task marked done",
    });
  }
  return entries.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}

export function TicketTimeline({
  page,
  mail,
  onMail,
}: {
  page: HelpdeskTicketPage;
  mail: TicketEmails | null;
  onMail: (state: TicketEmails) => void;
}) {
  const entries = entriesOf(page, mail, onMail);
  return (
    <ol aria-label="Timeline">
      {entries.map((entry, index) => (
        <li key={entry.key} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-full border",
                entry.tone === "default" && "border-border bg-muted text-muted-foreground",
                entry.tone === "success" && "border-transparent bg-success/10 text-success",
                entry.tone === "warning" && "border-transparent bg-marigold-100 text-marigold-900",
              )}
            >
              <entry.icon className="size-4" aria-hidden />
            </span>
            {index < entries.length - 1 ? <span className="w-px flex-1 bg-border" aria-hidden /> : null}
          </div>
          <div className={cn("grid min-w-0 flex-1 content-start gap-2", index < entries.length - 1 && "pb-6")}>
            <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-medium text-foreground">{entry.title}</span>
              {entry.support ? <Badge variant="muted">IT support</Badge> : null}
              <span className="text-xs text-muted-foreground tabular-nums">{formatDateTime(entry.at)}</span>
            </div>
            {entry.body}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Said({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm break-words whitespace-pre-wrap text-foreground">
      {children}
    </p>
  );
}

function Email({
  ticketId,
  email,
  onChange,
}: {
  ticketId: string;
  email: TicketEmail;
  onChange: (state: TicketEmails) => void;
}) {
  const [isSending, setIsSending] = useState(false);
  const base = `/products/helpdesk/tickets/${encodeURIComponent(ticketId)}/emails/${email.id}`;

  const sendAgain = async () => {
    setIsSending(true);
    try {
      const state = await post<TicketEmails>(`${base}/send`);
      const now = state.emails.find((item) => item.id === email.id);
      if (now?.emailed) toast.success("Email sent");
      else toast.error(now?.email_error ?? "The email was not sent.");
      onChange(state);
    } catch (caught) {
      toast.error(errorDetail(caught, "Could not send the email."));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <Said>{email.message}</Said>
      {email.files.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {email.files.map((file, index) => (
            <Button
              key={`${file.name}-${index}`}
              type="button"
              variant="outline"
              size="sm"
              className="max-w-full"
              onClick={() => {
                downloadFile(`${base}/files/${index}`, file.name).catch((caught) =>
                  toast.error(errorDetail(caught, "Could not download the file.")),
                );
              }}
            >
              <Paperclip />
              <span className="truncate">{file.name}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{formatBytes(file.size)}</span>
            </Button>
          ))}
        </div>
      ) : null}
      {email.emailed ? (
        email.cc.length > 0 ? (
          <p className="text-xs break-words text-muted-foreground">CC: {email.cc.join(", ")}</p>
        ) : null
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs text-destructive">
          <MailWarning className="size-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            Email not sent{email.email_error ? `: ${email.email_error}` : ""}
          </span>
          {email.can_resend ? (
            <Button type="button" variant="outline" size="sm" disabled={isSending} onClick={() => void sendAgain()}>
              {isSending ? <Loader2 className="animate-spin" /> : null} Send again
            </Button>
          ) : null}
        </div>
      )}
    </>
  );
}
