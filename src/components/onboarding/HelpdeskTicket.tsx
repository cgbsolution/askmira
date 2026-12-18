"use client";

import { AlertTriangle, Loader2, Send, Ticket } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { toastApiError } from "@/components/payroll-ops/shared";
import { Button } from "@/components/ui/button";
import { post } from "@/lib/api";
import type { OnboardingTask } from "@/lib/types/onboarding";

/** The notes sending leaves on an IT task; the badge below says the same thing. */
const HELPDESK_NOTE = /^(In CGB Helpdesk as ticket #\S+|Sent to CGB Helpdesk\.|Not sent to CGB Helpdesk \()/;

/** A task's instructions without the helpdesk notes, which `HelpdeskTicket` shows instead. */
export function withoutHelpdeskNotes(description: string | null): string | null {
  if (!description) return description;
  const kept = description
    .split("\n\n")
    .filter((part) => !HELPDESK_NOTE.test(part.trim()))
    .join("\n\n")
    .trim();
  return kept || null;
}

/** Where an IT task or item stands with CGB Helpdesk, as the API reports it. */
export interface HelpdeskStatus {
  helpdesk_state?: "sent" | "failed" | null;
  helpdesk_ticket?: string | null;
  helpdesk_problem?: string | null;
  can_send_to_helpdesk?: boolean;
}

/**
 * An IT task's (or exit item's) CGB Helpdesk ticket: its number once sent, or why
 * it was not sent, with HR's button to send it now. `send` posts it and answers
 * with where it stands after.
 */
export function HelpdeskTicketStatus({
  status,
  send,
}: {
  status: HelpdeskStatus;
  send: () => Promise<HelpdeskStatus>;
}) {
  const [isSending, setIsSending] = useState(false);
  if (!status.helpdesk_state && !status.can_send_to_helpdesk) return null;

  const sendNow = async () => {
    setIsSending(true);
    try {
      const after = await send();
      if (after.helpdesk_state === "sent") {
        toast.success(
          after.helpdesk_ticket
            ? `Sent to CGB Helpdesk as ticket #${after.helpdesk_ticket}`
            : "Sent to CGB Helpdesk",
        );
      } else {
        toast.error(after.helpdesk_problem ?? "CGB Helpdesk did not take it.");
      }
    } catch (caught) {
      toastApiError(caught, "It could not be sent to CGB Helpdesk.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
      {status.helpdesk_state === "sent" && (
        <span className="inline-flex items-center gap-1.5 text-foreground">
          <Ticket className="size-3.5 shrink-0 text-primary" aria-hidden />
          {status.helpdesk_ticket
            ? `CGB Helpdesk ticket #${status.helpdesk_ticket}`
            : "Sent to CGB Helpdesk"}
        </span>
      )}
      {status.helpdesk_state === "failed" && (
        <span className="inline-flex items-start gap-1.5 text-destructive">
          <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            Not sent to CGB Helpdesk
            {status.helpdesk_problem && (
              <span className="text-foreground"> — {status.helpdesk_problem}</span>
            )}
          </span>
        </span>
      )}
      {!status.helpdesk_state && (
        <span className="text-muted-foreground">Not in CGB Helpdesk yet</span>
      )}
      {status.can_send_to_helpdesk && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7"
          disabled={isSending}
          onClick={() => void sendNow()}
        >
          {isSending ? <Loader2 className="animate-spin" /> : <Send />}
          {status.helpdesk_state === "failed" ? "Send again" : "Send to helpdesk"}
        </Button>
      )}
    </div>
  );
}

/** A joiner's IT task and its CGB Helpdesk ticket. */
export function HelpdeskTicket({
  task,
  onChanged,
}: {
  task: OnboardingTask;
  onChanged: (task: OnboardingTask) => void;
}) {
  if (task.owner_type !== "it") return null;
  return (
    <HelpdeskTicketStatus
      status={task}
      send={async () => {
        const updated = await post<OnboardingTask>(`/onboarding/tasks/${task.id}/helpdesk`);
        onChanged(updated);
        return updated;
      }}
    />
  );
}
