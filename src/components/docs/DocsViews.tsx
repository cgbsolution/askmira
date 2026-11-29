"use client";

import { UserX } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import React from "react";

import { EmptyState } from "@/components/common/EmptyState";
import { PageShell } from "@/components/common/PageShell";
import { CompanyDocumentsPanel } from "@/components/docs/CompanyDocuments";
import { DocumentsPanel } from "@/components/docs/DocumentsPanel";
import { LetterheadPanel } from "@/components/docs/LetterheadPanel";
import { LettersPanel } from "@/components/docs/LettersPanel";
import { JoiningTemplatesPanel } from "@/components/onboarding/joining/JoiningTemplatesPanel";
import { TemplatesPanel } from "@/components/docs/TemplatesPanel";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/AuthContext";

/** /docs — your own vault, letters and the company's policies; HR also gets the company vault and expiries. */
export function MyDocumentsView() {
  const { user, hasRole } = useAuth();
  const isHr = hasRole("admin", "sub_admin");
  const hasRecord = Boolean(user?.employee_id);
  const me = user?.employee_id
    ? { id: user.employee_id, label: user.full_name }
    : null;

  const own = hasRecord ? (
    <div className="grid gap-6">
      {/* No letters here: each one reaches the employee as a link in its email,
          where they read, sign and download it. */}
      <DocumentsPanel title="My documents" employee={me} />
    </div>
  ) : (
    <Card tier="tier1">
      <EmptyState
        icon={UserX}
        title="Your login is not linked to an employee record"
        description="Documents belong to an employee record. Ask HR to link your login."
      />
    </Card>
  );

  return (
    <PageShell
      title="Documents"
      description={
        isHr
          ? "ID proofs, contracts and letters — kept with the employee record."
          : "ID proofs, certificates and contracts — kept with your employee record."
      }
    >
      {isHr ? (
        <Tabs defaultValue="company">
          <TabsList>
            <TabsTrigger value="company">All employees</TabsTrigger>
            <TabsTrigger value="verify">To verify</TabsTrigger>
            <TabsTrigger value="expiring">Expiring</TabsTrigger>
            <TabsTrigger value="policies">Company documents</TabsTrigger>
            <TabsTrigger value="mine">Mine</TabsTrigger>
          </TabsList>
          <TabsContent value="company" className="mt-4">
            <DocumentsPanel title="Employee vault" showEmployee />
          </TabsContent>
          <TabsContent value="verify" className="mt-4">
            <DocumentsPanel
              title="Uploaded by employees"
              showEmployee
              verification="pending"
            />
          </TabsContent>
          <TabsContent value="expiring" className="mt-4">
            <DocumentsPanel
              title="Expiring documents"
              showEmployee
              expiringOnly
            />
          </TabsContent>
          <TabsContent value="policies" className="mt-4">
            <CompanyDocumentsPanel />
          </TabsContent>
          <TabsContent value="mine" className="mt-4">
            {own}
          </TabsContent>
        </Tabs>
      ) : (
        <div className="grid gap-6">
          {own}
          <CompanyDocumentsPanel title="Company policies" />
        </div>
      )}
    </PageShell>
  );
}

export function LettersView() {
  return (
    <PageShell
      title="Letters"
      description="Issue, approve, sign and verify employment letters. Every letter keeps a fixed, hash-checked copy."
    >
      <LettersPanel manage title="Issued letters" />
    </PageShell>
  );
}

export function LetterheadView() {
  return (
    <PageShell
      title="Letterhead"
      description="The paper every letter is printed on: colours, logo, contact details and signature."
    >
      <LetterheadPanel />
    </PageShell>
  );
}

export function TemplatesView() {
  const router = useRouter();
  const tab = useSearchParams().get("tab") === "joining" ? "joining" : "letters";
  return (
    <PageShell
      title="Templates"
      description="Letters with merge fields, approval and signature rules, and the joining forms new joiners fill in."
    >
      <Tabs
        value={tab}
        onValueChange={(next) => router.replace(next === "joining" ? "/docs/templates?tab=joining" : "/docs/templates")}
        className="gap-4"
      >
        <TabsList>
          <TabsTrigger value="letters">Letters</TabsTrigger>
          <TabsTrigger value="joining">Joining forms</TabsTrigger>
        </TabsList>
        <TabsContent value="letters">
          <TemplatesPanel />
        </TabsContent>
        <TabsContent value="joining">
          <JoiningTemplatesPanel />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
