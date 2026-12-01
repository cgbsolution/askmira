"use client";

import { Check, Loader2, Lock, TriangleAlert, X } from "lucide-react";
import React, { useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { post } from "@/lib/api";
import type { RegularisationOutcome, RegularisationQueueItem } from "@/lib/types/attendance";
import { formatDateRange, formatDay } from "@/lib/utils";

import { errorDetail, STATUS_LABELS } from "./shared";

/**
 * Requests sent at a time. Each approval works a day out again, so a hundred in
 * one go could outlast the proxy's time limit; this way each call is short and
 * the progress bar moves.
 */
const BATCH = 10;
const BATCH_TIMEOUT = 90_000;

type Tally = { approved: number; rejected: number; advanced: number };

/** How the run went, when there is something to read before closing. */
type Result = {
  tally: Tally;
  /** Left as they were, each with the server's reason. */
  failed: { item: RegularisationQueueItem; reason: string }[];
  /** A call that did not come back, so the rest were not sent. */
  stopped: string | null;
};

function requests(count: number): string {
  return `${count} ${count === 1 ? "request" : "requests"}`;
}

/** "Approved 98 requests. 3 went to the next approver." */
function summary({ approved, rejected, advanced }: Tally): string {
  const parts: string[] = [];
  if (approved) parts.push(`Approved ${requests(approved)}.`);
  if (rejected) parts.push(`Rejected ${requests(rejected)}.`);
  if (advanced) parts.push(`${requests(advanced)} approved and passed to the next approver.`);
  return parts.join(" ") || "Nothing was changed.";
}

function RequestLine({ item, children }: { item: RegularisationQueueItem; children: React.ReactNode }) {
  return (
    <li className="px-3 py-2 text-sm">
      <p className="font-medium break-words text-foreground">
        {item.employee_name}{" "}
        <span className="font-normal text-muted-foreground">
          {item.employee_code} · {formatDay(item.attendance_date, true)}
        </span>
      </p>
      <p className="text-xs text-muted-foreground">{children}</p>
    </li>
  );
}

function RequestList({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <ScrollArea className="max-h-[32dvh] rounded-md border" role="region" aria-label={label}>
      <ul className="divide-y divide-border">{children}</ul>
    </ScrollArea>
  );
}

/**
 * Attendance review → Requests, a selection → Approve or Reject.
 *
 * Says what is about to happen, to whom, then decides the requests a batch at a
 * time. One the server refuses (its period is locked, somebody decided it
 * meanwhile) is left as it was and listed with the reason; the rest go through.
 * If a call does not come back, nothing more is sent.
 */
export function BulkDecisionDialog({
  items,
  approve,
  onClose,
  onDecided,
}: {
  /** What was ticked when Approve or Reject was pressed. */
  items: RegularisationQueueItem[];
  approve: boolean;
  onClose: () => void;
  /** Once the run is over; `finished` is false if it stopped part-way. */
  onDecided: (finished: boolean) => void;
}) {
  const [note, setNote] = useState("");
  const [noteTouched, setNoteTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [sent, setSent] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const noteOk = approve || note.trim().length > 0;
  const dates = items.map((item) => item.attendance_date).sort();
  const people = new Set(items.map((item) => item.employee_id)).size;
  const locked = approve ? items.filter((item) => item.period_locked).length : 0;

  const run = async () => {
    setNoteTouched(true);
    if (!noteOk || running) return;
    setRunning(true);
    const tally: Tally = { approved: 0, rejected: 0, advanced: 0 };
    const failed: Result["failed"] = [];
    let stopped: string | null = null;
    for (let start = 0; start < items.length; start += BATCH) {
      const batch = items.slice(start, start + BATCH);
      try {
        const outcomes = await post<RegularisationOutcome[]>(
          "/attendance/regularisations/decide",
          {
            regularisation_ids: batch.map((item) => item.id),
            approve,
            note: approve ? null : note.trim(),
          },
          { timeout: BATCH_TIMEOUT },
        );
        for (const { id, outcome, detail } of outcomes) {
          if (outcome !== "failed") {
            tally[outcome] += 1;
            continue;
          }
          const item = batch.find((candidate) => candidate.id === id);
          if (item) failed.push({ item, reason: detail ?? "It could not be decided." });
        }
        setSent(start + batch.length);
      } catch (caught) {
        stopped = errorDetail(caught, "The decisions could not be recorded.");
        break;
      }
    }
    setRunning(false);
    onDecided(stopped === null);
    if (stopped === null && failed.length === 0) {
      toast.success(summary(tally));
      onClose();
    } else {
      setResult({ tally, failed, stopped });
    }
  };

  const verb = approve ? "Approve" : "Reject";

  return (
    <Dialog open onOpenChange={(open) => !open && !running && onClose()}>
      {/* Focus rests on the dialog itself while its buttons are off: no ring round it. */}
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto outline-none sm:max-w-lg"
        showCloseButton={!running}
      >
        {result ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {result.stopped
                  ? "Stopped before the end"
                  : `${requests(result.failed.length)} could not be ${approve ? "approved" : "rejected"}`}
              </DialogTitle>
              <DialogDescription>{summary(result.tally)}</DialogDescription>
            </DialogHeader>
            {result.stopped && (
              <Alert variant="destructive">
                <TriangleAlert />
                <AlertDescription>
                  <p>{result.stopped}</p>
                  <p>
                    The list has been refreshed. Anything already decided has left it, and the rest
                    are still ticked, so you can try them again.
                  </p>
                </AlertDescription>
              </Alert>
            )}
            {result.failed.length > 0 && (
              <>
                <p className="text-sm text-muted-foreground">
                  {result.failed.length === 1 ? "This one was" : "These were"} left as{" "}
                  {result.failed.length === 1 ? "it was" : "they were"}:
                </p>
                <RequestList label="Requests that were not decided">
                  {result.failed.map(({ item, reason }) => (
                    <RequestLine key={item.id} item={item}>
                      {reason}
                    </RequestLine>
                  ))}
                </RequestList>
              </>
            )}
            <DialogFooter>
              <Button autoFocus onClick={onClose}>
                Close
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                {verb} {requests(items.length)}?
              </DialogTitle>
              <DialogDescription>
                {people} {people === 1 ? "person" : "people"},{" "}
                {formatDateRange(dates[0], dates[dates.length - 1])}.{" "}
                {approve
                  ? "Each day changes to what was asked, and everyone is told."
                  : "The days stay as recorded, and everyone sees your reason."}
              </DialogDescription>
            </DialogHeader>

            <RequestList label="Requests to decide">
              {items.map((item) => (
                <RequestLine key={item.id} item={item}>
                  {item.current_status ? STATUS_LABELS[item.current_status] : "Not computed"} →{" "}
                  {STATUS_LABELS[item.requested_status]}
                  {item.period_locked && " · Period locked"}
                </RequestLine>
              ))}
            </RequestList>

            {locked > 0 && (
              <Alert variant="warning">
                <Lock />
                <AlertDescription>
                  {locked === items.length
                    ? locked === 1
                      ? "This day is"
                      : "All of these days are"
                    : `${locked} of these days ${locked === 1 ? "is" : "are"}`}{" "}
                  in a period locked for payroll. Their final approval will be refused until HR
                  unlocks the period, and they will stay in this list.
                </AlertDescription>
              </Alert>
            )}

            {!approve && (
              <div className="grid gap-1.5">
                <Label htmlFor="bulk-reject-note">Reason</Label>
                <Textarea
                  id="bulk-reject-note"
                  rows={3}
                  maxLength={1000}
                  value={note}
                  disabled={running}
                  aria-invalid={noteTouched && !noteOk}
                  aria-describedby={noteTouched && !noteOk ? "bulk-reject-note-error" : undefined}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="e.g. The badge log shows no entry on these days. Please apply for leave instead."
                />
                {noteTouched && !noteOk && (
                  <p id="bulk-reject-note-error" className="text-xs text-destructive">
                    A reason is required to reject.
                  </p>
                )}
              </div>
            )}

            {running && (
              <div className="grid gap-2" aria-live="polite">
                <Progress
                  value={Math.round((sent / items.length) * 100)}
                  aria-label={approve ? "Approving" : "Rejecting"}
                />
                <p className="text-xs text-muted-foreground tabular-nums">
                  {sent} of {items.length} done. Keep this page open until it finishes.
                </p>
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" disabled={running} onClick={onClose}>
                Back
              </Button>
              <Button
                variant={approve ? "default" : "destructive"}
                disabled={running}
                onClick={() => void run()}
              >
                {running ? <Loader2 className="animate-spin" /> : approve ? <Check /> : <X />}
                {running ? (approve ? "Approving…" : "Rejecting…") : `${verb} ${requests(items.length)}`}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
