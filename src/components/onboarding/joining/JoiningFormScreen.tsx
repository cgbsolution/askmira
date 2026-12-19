"use client";

import { ArrowLeft, ArrowRight, BadgeCheck, Building2, CalendarClock, Loader2, Send, ShieldAlert } from "lucide-react";
import React, { Fragment, useEffect, useMemo, useState } from "react";

import {
  bySection,
  checkJoiningAnswer,
  JoiningFieldInput,
  type JoiningValue,
} from "@/components/onboarding/joining/JoiningFieldInput";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, get, post } from "@/lib/api";
import type { JoiningPublicForm } from "@/lib/types/joining";
import { formatDate } from "@/lib/utils";

const CLOSED: Record<string, { title: string; text: string }> = {
  expired: {
    title: "This link has expired",
    text: "Joining form links work for 2 days. Ask HR to send the form again.",
  },
  cancelled: {
    title: "This form was withdrawn",
    text: "HR withdrew this joining form. Contact them if you think that is a mistake.",
  },
  added: {
    title: "You are all set",
    text: "HR has already added you with these details. Contact HR if anything needs changing.",
  },
};

const CURRENT = "current_address.";
const PERMANENT = "permanent_address.";

/**
 * The joining form a new joiner opens from HR's email. No sign-in: the link is
 * the key. It never shows answers already sent; once sent, it says thank you.
 *
 * Filled in step by step, one section of the form per step: Next checks only
 * that step, Back keeps every answer, and Send checks the whole form again. A
 * problem the server finds takes them to the step it is on. Where the form asks
 * for both addresses, "Same as permanent address" fills the temporary one.
 */
export function JoiningFormScreen({ token }: { token: string }) {
  const [form, setForm] = useState<JoiningPublicForm | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, JoiningValue>>({});
  const [files, setFiles] = useState<Record<string, File[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [sameAddress, setSameAddress] = useState(false);

  useEffect(() => {
    let live = true;
    get<JoiningPublicForm>(`/public/joining-forms/${encodeURIComponent(token)}`, { skipAuthRedirect: true })
      .then((found) => {
        if (!live) return;
        setForm(found);
        // The email HR sent it to starts in the email box; they can change it.
        const email = found.fields.find((f) => f.saves_to === "personal_email");
        if (email) setValues((current) => ({ [email.key]: found.candidate_email, ...current }));
      })
      .catch((caught) => {
        if (live) setLoadError(caught instanceof ApiError ? caught.detail : "The form could not be opened.");
      });
    return () => {
      live = false;
    };
  }, [token]);

  const sections = useMemo(() => bySection(form?.fields ?? []), [form]);

  /** Temporary-address field key → the permanent-address field key it copies. */
  const addressPairs = useMemo(() => {
    const fields = form?.fields ?? [];
    const pairs: Record<string, string> = {};
    for (const field of fields) {
      if (!field.saves_to?.startsWith(CURRENT)) continue;
      const twin = fields.find((f) => f.saves_to === PERMANENT + field.saves_to!.slice(CURRENT.length));
      if (twin) pairs[field.key] = twin.key;
    }
    return pairs;
  }, [form]);
  const hasPairs = Object.keys(addressPairs).length > 0;

  /** The answers as they will be sent: the temporary address copied while the box is ticked. */
  const effective = useMemo(() => {
    if (!sameAddress) return values;
    const out = { ...values };
    for (const [temp, perm] of Object.entries(addressPairs)) out[temp] = values[perm] ?? "";
    return out;
  }, [values, sameAddress, addressPairs]);

  const stepOf = (key: string) => sections.findIndex((group) => group.fields.some((f) => f.key === key));

  const problemsIn = (indexes: number[]) => {
    const found: Record<string, string> = {};
    for (const index of indexes) {
      for (const field of sections[index]?.fields ?? []) {
        const message = checkJoiningAnswer(field, effective[field.key], files[field.key] ?? []);
        if (message) found[field.key] = message;
      }
    }
    return found;
  };

  const show = (index: number, focusKey?: string) => {
    setStep(index);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (focusKey) setTimeout(() => document.getElementById(`joining-${focusKey}`)?.focus(), 50);
  };

  const next = () => {
    const found = problemsIn([step]);
    setErrors((current) => ({ ...current, ...found }));
    if (Object.keys(found).length > 0) {
      setProblem("Some answers on this step need a fix — they are marked in red.");
      document.getElementById(`joining-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setProblem(null);
    show(step + 1);
  };

  const submit = async () => {
    if (!form) return;
    const found = problemsIn(sections.map((_, i) => i));
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0];
      setProblem("Some answers need a fix — they are marked in red.");
      show(Math.max(0, stepOf(first)), first);
      return;
    }
    const body = new FormData();
    const answers: Record<string, JoiningValue> = {};
    for (const field of form.fields) {
      const value = effective[field.key];
      if (field.type !== "file" && value !== undefined && value !== "") answers[field.key] = value;
    }
    body.append("answers", JSON.stringify(answers));
    for (const [key, list] of Object.entries(files)) {
      for (const file of list) body.append(`file:${key}`, file, file.name);
    }
    setSending(true);
    setProblem(null);
    try {
      const done = await post<{ submitted_at: string }>(
        `/public/joining-forms/${encodeURIComponent(token)}`,
        body,
        { skipAuthRedirect: true },
      );
      setSentAt(done.submitted_at);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fields = (caught.payload as { fields?: Record<string, string> } | undefined)?.fields;
        if (fields && Object.keys(fields).length > 0) {
          setErrors(fields);
          const first = Object.keys(fields)[0];
          show(Math.max(0, stepOf(first)), first);
        }
        setProblem(caught.detail);
      } else {
        setProblem("The form could not be sent. Check your connection and try again.");
      }
    } finally {
      setSending(false);
    }
  };

  const header = form && (
    <div className="flex items-center gap-3">
      {form.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- the API serves the logo; no Next image loader.
        <img src={form.logo_url} alt={form.company_name} className="h-10 w-auto max-w-[160px] object-contain" />
      ) : (
        <Building2 className="size-8 text-brand-600" />
      )}
      <div className="grid">
        <span className="text-sm font-semibold">{form.company_name}</span>
        <span className="text-xs text-muted-foreground">{form.form_name}</span>
      </div>
    </div>
  );

  if (loadError) {
    return (
      <div className="mx-auto grid max-w-xl gap-4">
        <Alert variant="destructive">
          <ShieldAlert />
          <AlertTitle>This form cannot be opened</AlertTitle>
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!form) {
    return (
      <div className="mx-auto grid max-w-3xl gap-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (sentAt || form.state === "submitted") {
    return (
      <div className="mx-auto grid max-w-xl gap-4">
        {header}
        <Card>
          <CardContent className="flex items-start gap-3 pt-6">
            <BadgeCheck className="mt-0.5 size-6 shrink-0 text-success" />
            <div className="grid gap-1">
              <p className="font-semibold">Thank you — your joining details are with {form.company_name}.</p>
              <p className="text-sm text-muted-foreground">
                Sent {formatDate(sentAt ?? form.submitted_at ?? new Date().toISOString())}. HR will
                get in touch if anything is missing. You can close this page.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const closed = CLOSED[form.state];
  if (closed) {
    return (
      <div className="mx-auto grid max-w-xl gap-4">
        {header}
        <Alert>
          <ShieldAlert />
          <AlertTitle>{closed.title}</AlertTitle>
          <AlertDescription>{closed.text}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const last = sections.length - 1;
  const group = sections[step];
  // "Same as permanent address" sits just before the step's first current-address field.
  const firstPairHere = hasPairs ? group.fields.find((f) => f.key in addressPairs)?.key : undefined;

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      {header}
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            {form.candidate_name ? `Welcome, ${form.candidate_name}` : form.form_name}
          </CardTitle>
          <CardDescription className="max-w-prose leading-relaxed whitespace-pre-line">
            {form.intro ?? "Please fill in your joining details."}
          </CardDescription>
          <p className="mt-2 flex items-center gap-2 text-sm">
            <CalendarClock className="size-4 shrink-0 text-brand-600" />
            Link open until {formatDate(form.expires_at)}
          </p>
        </CardHeader>
        <CardContent className="grid gap-6">
          <section className="grid gap-4" aria-labelledby="joining-step-title">
            {/* Where they are: the step, its name, and a thin bar. Back and Next move between steps. */}
            <div className="grid gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Step {step + 1} of {sections.length}
              </p>
              <h2 id="joining-step-title" className="text-lg font-semibold">
                {group.section}
              </h2>
              <Progress
                value={((step + 1) / sections.length) * 100}
                className="h-1.5"
                aria-label={`Step ${step + 1} of ${sections.length}`}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {group.fields.map((field) => {
                const copied = sameAddress && field.key in addressPairs;
                const input = (
                  <JoiningFieldInput
                    key={field.key}
                    field={field}
                    value={effective[field.key]}
                    files={files[field.key] ?? []}
                    error={errors[field.key]}
                    maxFiles={form.max_files_per_field}
                    maxBytes={form.max_file_bytes}
                    disabled={sending || copied}
                    onValue={(value) => {
                      setValues((current) => ({ ...current, [field.key]: value }));
                      setErrors(({ [field.key]: _gone, ...rest }) => rest);
                    }}
                    onFiles={(list) => {
                      setFiles((current) => ({ ...current, [field.key]: list }));
                      setErrors(({ [field.key]: _gone, ...rest }) => rest);
                    }}
                  />
                );
                if (field.key !== firstPairHere) return input;
                return (
                  <Fragment key={field.key}>
                    <Label className="flex items-center gap-2 text-sm font-normal sm:col-span-2">
                      <Checkbox
                        checked={sameAddress}
                        disabled={sending}
                        onCheckedChange={(on) => {
                          setSameAddress(on === true);
                          setErrors((current) => {
                            const rest = { ...current };
                            for (const key of Object.keys(addressPairs)) delete rest[key];
                            return rest;
                          });
                        }}
                      />
                      Same as permanent address
                    </Label>
                    {input}
                  </Fragment>
                );
              })}
            </div>
          </section>

          {problem && (
            <Alert variant="destructive">
              <ShieldAlert />
              <AlertDescription>{problem}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button type="button" variant="outline" disabled={sending || step === 0} onClick={() => show(step - 1)}>
              <ArrowLeft /> Back
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Your details go only to {form.company_name}&apos;s HR team.
            </p>
            {step < last ? (
              <Button type="button" variant="accent" disabled={sending} onClick={next}>
                Next <ArrowRight />
              </Button>
            ) : (
              <Button type="button" variant="accent" disabled={sending} onClick={() => void submit()}>
                {sending ? <Loader2 className="animate-spin" /> : <Send />}
                Send my joining details
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
