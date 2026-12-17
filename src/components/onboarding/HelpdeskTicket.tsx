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

/**
 * An IT task's CGB Helpdesk ticket: its number once sent, or why it was not sent,
 * with HR's button to send it now (a failure at the start, or never sent).
 */
export function HelpdeskTicket({
  task,
  onChanged,
}: {
  task: OnboardingTask;
  onChanged: (task: OnboardingTask) => void;
}) {
  const [isSending, setIsSending] = useState(false);
  if (task.owner_type !== "it") return null;
  if (!task.helpdesk_state && !task.can_send_to_helpdesk) return null;

  const send = async () => {
    setIsSending(true);
    try {
      const updated = await post<OnboardingTask>(`/onboarding/tasks/${task.id}/helpdesk`);
      onChanged(updated);
      if (updated.helpdesk_state === "sent") {
        toast.success(
          updated.helpdesk_ticket
            ? `Sent to CGB Helpdesk as ticket #${updated.helpdesk_ticket}`
            : "Sent to CGB Helpdesk",
        );
      } else {
        toast.error(updated.helpdesk_problem ?? "CGB Helpdesk did not take it.");
      }
    } catch (caught) {
      toastApiError(caught, "It could not be sent to CGB Helpdesk.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
      {task.helpdesk_state === "sent" && (
        <span className="inline-flex items-center gap-1.5 text-foreground">
          <Ticket className="size-3.5 shrink-0 text-primary" aria-hidden />
          {task.helpdesk_ticket
            ? `CGB Helpdesk ticket #${task.helpdesk_ticket}`
            : "Sent to CGB Helpdesk"}
        </span>
      )}
      {task.helpdesk_state === "failed" && (
        <span className="inline-flex items-start gap-1.5 text-destructive">
          <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            Not sent to CGB Helpdesk
            {task.helpdesk_problem && (
              <span className="text-foreground"> — {task.helpdesk_problem}</span>
            )}
          </span>
        </span>
      )}
      {!task.helpdesk_state && (
        <span className="text-muted-foreground">Not in CGB Helpdesk yet</span>
      )}
      {task.can_send_to_helpdesk && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7"
          disabled={isSending}
          onClick={() => void send()}
        >
          {isSending ? <Loader2 className="animate-spin" /> : <Send />}
          {task.helpdesk_state === "failed" ? "Send again" : "Send to helpdesk"}
        </Button>
      )}
    </div>
  );
}
