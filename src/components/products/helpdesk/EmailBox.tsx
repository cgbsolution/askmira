"use client";

import { FileText, Loader2, Paperclip, Send, UserPlus, X } from "lucide-react";
import React, { useRef, useState } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common/FormField";
import { InlineError, errorDetail, formatBytes } from "@/components/helpdesk/shared";
import { Button } from "@/components/ui/button";
import { HiddenFileInput } from "@/components/ui/file-input";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { post } from "@/lib/api";

import type { TicketEmails } from "./types";

const MAX_FILES = 5;
const ACCEPT = ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg";

/**
 * Write to the other side of the ticket by email, as often as needed. AskMiraa
 * knows who that is and copies the sender; only when it does not know does the
 * form ask for an address. Sent as Conversation it is only a message; sent as
 * Task it marks the onboarding task done too.
 */
export function EmailBox({
  ticketId,
  state,
  onSent,
}: {
  ticketId: string;
  state: TicketEmails;
  onSent: (state: TicketEmails) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<"conversation" | "task">("conversation");
  const [message, setMessage] = useState("");
  const [to, setTo] = useState(state.to_suggestion ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [showCc, setShowCc] = useState(false);
  const [cc, setCc] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const addFiles = (picked: File[]) => {
    const next = [...files, ...picked];
    setError(next.length > MAX_FILES ? `Attach at most ${MAX_FILES} files.` : null);
    setFiles(next.slice(0, MAX_FILES));
  };

  const send = async () => {
    if (!message.trim()) return setError("Write a message first.");
    if (!state.to && !to.trim()) return setError("Say who to send this to.");
    setError(null);
    setIsSending(true);
    const form = new FormData();
    form.append("message", message.trim());
    form.append("kind", kind);
    if (!state.to) form.append("to", to.trim());
    if (showCc) {
      cc.split(/[\s,;]+/).filter(Boolean).forEach((address) => form.append("cc", address));
    }
    files.forEach((file) => form.append("files", file));
    try {
      const next = await post<TicketEmails>(
        `/products/helpdesk/tickets/${encodeURIComponent(ticketId)}/emails`,
        form,
      );
      const saved = kind === "task" ? "Task marked done" : "Message saved";
      if (next.emails.at(-1)?.emailed) toast.success(kind === "task" ? "Task marked done and email sent" : "Email sent");
      else toast.warning(`${saved}, but the email was not sent`);
      setKind("conversation");
      setMessage("");
      setFiles([]);
      setCc("");
      setShowCc(false);
      onSent(next);
    } catch (caught) {
      setError(errorDetail(caught, "Could not send the message."));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form
      className="grid gap-3 rounded-lg border border-border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <Select
        value={kind}
        disabled={isSending}
        onValueChange={(value) => setKind(value === "task" ? "task" : "conversation")}
      >
        <SelectTrigger aria-label="Type of message" className="w-full sm:w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="conversation">Conversation</SelectItem>
          <SelectItem value="task" disabled={!state.can_finish}>
            {state.done ? "Task (already done)" : "Task (mark as done)"}
          </SelectItem>
        </SelectContent>
      </Select>
      {state.to ? null : (
        <FormField htmlFor={`hd-to-${ticketId}`} label="To">
          <Input
            id={`hd-to-${ticketId}`}
            value={to}
            disabled={isSending}
            onChange={(event) => setTo(event.target.value)}
            placeholder="name@company.com"
          />
        </FormField>
      )}
      <Textarea
        aria-label="Message"
        rows={4}
        maxLength={3500}
        value={message}
        disabled={isSending}
        onChange={(event) => setMessage(event.target.value)}
        placeholder={state.to ? `Write to ${state.to}. Don't include passwords.` : "Write a message. Don't include passwords."}
      />
      {files.length > 0 ? (
        <ul className="grid gap-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center gap-2 rounded-md border border-border py-1 pr-1 pl-3 text-sm"
            >
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate">{file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatBytes(file.size)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="ml-auto"
                aria-label={`Remove ${file.name}`}
                disabled={isSending}
                onClick={() => setFiles(files.filter((_, at) => at !== index))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {showCc ? (
        <FormField htmlFor={`hd-cc-${ticketId}`} label="CC">
          <Input
            id={`hd-cc-${ticketId}`}
            value={cc}
            disabled={isSending}
            onChange={(event) => setCc(event.target.value)}
            placeholder="name@company.com, another@company.com"
          />
        </FormField>
      ) : null}
      {error ? <InlineError>{error}</InlineError> : null}
      <div className="flex flex-wrap items-center gap-2">
        <HiddenFileInput
          ref={picker}
          accept={ACCEPT}
          multiple
          aria-label="Upload files"
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
            // So the same file can be chosen again after it is removed.
            event.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={isSending || files.length >= MAX_FILES}
          onClick={() => picker.current?.click()}
        >
          <Paperclip /> Upload files
        </Button>
        {showCc ? null : (
          <Button type="button" variant="ghost" disabled={isSending} onClick={() => setShowCc(true)}>
            <UserPlus /> Add CC
          </Button>
        )}
        <Button type="submit" className="ml-auto" disabled={isSending}>
          {isSending ? <Loader2 className="animate-spin" /> : <Send />} {kind === "task" ? "Send and mark done" : "Send"}
        </Button>
      </div>
    </form>
  );
}
