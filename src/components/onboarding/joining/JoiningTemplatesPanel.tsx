"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Copy, FileSignature, Pencil, Plus } from "lucide-react";
import React, { useState } from "react";

import { DataTable } from "@/components/common/data-table/DataTable";
import { JoiningTemplateEditor } from "@/components/onboarding/joining/JoiningTemplateEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useApiQuery } from "@/hooks/useApiQuery";
import type { JoiningTemplate } from "@/lib/types/joining";
import { formatDate } from "@/lib/utils";

/**
 * Documents → Templates → Joining forms: the forms new joiners fill in from
 * the link HR emails them (Onboarding → Add employees → Joining forms).
 */
export function JoiningTemplatesPanel() {
  const [showAll, setShowAll] = useState(false);
  const { data, error, isLoading, reload } = useApiQuery<JoiningTemplate[]>(
    `/onboarding/joining-forms/templates${showAll ? "?include_inactive=true" : ""}`,
  );
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<JoiningTemplate | null>(null);

  const openEditor = (template: JoiningTemplate | null, copy = false) => {
    setEditing(
      template && copy
        ? { ...template, id: "", name: `${template.name} (copy)`, is_default: false, active: true }
        : template,
    );
    setOpen(true);
  };

  const columns: ColumnDef<JoiningTemplate>[] = [
    {
      accessorKey: "name",
      header: "Form",
      meta: { cellClassName: "font-medium text-foreground" },
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-2">
          {row.original.name}
          <Badge variant="accent">Collects joining details</Badge>
          {row.original.is_default && <Badge variant="secondary">Default</Badge>}
          {!row.original.active && <Badge variant="muted">Not in use</Badge>}
        </div>
      ),
    },
    {
      accessorKey: "field_count",
      header: "Questions",
      cell: ({ row }) => (
        <>
          {row.original.field_count}
          <div className="text-xs text-muted-foreground">{row.original.mapped_count} fill the record</div>
        </>
      ),
    },
    {
      accessorKey: "updated_at",
      header: "Last changed",
      cell: ({ row }) => formatDate(row.original.updated_at),
    },
    {
      id: "actions",
      header: "Actions",
      enableHiding: false,
      meta: { className: "text-right", text: false },
      cell: ({ row }) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => openEditor(row.original)}>
            <Pencil /> Edit
          </Button>
          <Button size="sm" variant="ghost" aria-label={`Copy ${row.original.name}`} onClick={() => openEditor(row.original, true)}>
            <Copy />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        title="Joining forms"
        description="What a new joiner fills in from the link HR emails them. Editing a form never changes one already sent."
        columns={columns}
        data={data ?? []}
        getRowId={(row) => row.id}
        noun="forms"
        exportName={false}
        searchPlaceholder="Search joining forms"
        isLoading={isLoading}
        error={error?.detail}
        onRetry={reload}
        actions={
          <>
            <div className="flex items-center gap-2">
              <Switch id="jf-show-all" checked={showAll} onCheckedChange={setShowAll} />
              <Label htmlFor="jf-show-all" className="text-sm font-normal">
                Show forms not in use
              </Label>
            </div>
            <Button size="sm" variant="accent" onClick={() => openEditor(null)}>
              <Plus /> New joining form
            </Button>
          </>
        }
        empty={{
          icon: FileSignature,
          title: "No joining forms",
          description: "Create one to send to new joiners.",
        }}
      />
      <JoiningTemplateEditor
        open={open}
        template={editing && editing.id ? editing : null}
        copyFrom={editing && !editing.id ? editing : null}
        onOpenChange={setOpen}
        onSaved={reload}
      />
    </>
  );
}
