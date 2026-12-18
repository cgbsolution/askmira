"use client";

import { useRouter } from "next/navigation";
import React from "react";

import { PageShell } from "@/components/common/PageShell";
import { JoiningFormsPanel } from "@/components/onboarding/joining/JoiningFormsPanel";

/**
 * Onboarding → Pre-offer (the joining forms): its own page, at the top of
 * Onboarding. "Add as joiner" opens Add employees' one-person form, filled
 * from what came back.
 */
export function JoiningFormsView() {
  const router = useRouter();
  return (
    <PageShell
      title="Pre-offer"
      description="Send a new joiner a form to fill in their own details, then add them as an employee from what they sent back."
    >
      <JoiningFormsPanel
        onAddAsJoiner={(prefill) =>
          router.push(`/onboarding/new?joining=${encodeURIComponent(prefill.request_id)}`)
        }
      />
    </PageShell>
  );
}
