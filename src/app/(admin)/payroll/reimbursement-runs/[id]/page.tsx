"use client";

import { useParams } from "next/navigation";
import React from "react";

import { ReimbursementRunView } from "@/components/payroll/reimbursement-runs/ReimbursementRunView";

/** One reimbursement run (Tier 1: every figure is money paid back). */
export default function ReimbursementRunPage() {
  const { id } = useParams<{ id: string }>();
  return <ReimbursementRunView runId={id} />;
}
