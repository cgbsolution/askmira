"use client";

import { ArrowDown, ArrowUp, Eye, Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common/FormField";
import { bySection, JoiningFieldInput } from "@/components/onboarding/joining/JoiningFieldInput";
import { apiMessage } from "@/components/people/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useApiQuery } from "@/hooks/useApiQuery";
import { post, put } from "@/lib/api";
import {
  FIELD_TYPE_LABEL,
  type JoiningField,
  type JoiningFieldType,
  type JoiningTarget,
  type JoiningTemplate,
} from "@/lib/types/joining";

const NOWHERE = "__nowhere__";
const FREE_TYPES: JoiningFieldType[] = ["text", "long_text", "date", "email", "phone", "number", "choice", "state", "file", "consent"];

type Draft = {
  name: string;
  intro: string;
  is_default: boolean;
  active: boolean;
  fields: JoiningField[];
};

function slug(label: string, taken: Set<string>): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^(\d)/, "f_$1")
      .slice(0, 40) || "field";
  let key = /^[a-z]/.test(base) ? base : `f_${base}`;
  for (let n = 2; taken.has(key); n += 1) key = `${base.slice(0, 36)}_${n}`;
  return key;
}

function blankField(section: string, taken: Set<string>): JoiningField {
  return {
    key: slug(`question ${taken.size + 1}`, taken),
    label: "",
    type: "text",
    section,
    required: false,
    options: [],
    saves_to: null,
    help: null,
  };
}

/**
 * Edit a joining form: its name, the note at the top, and its questions —
 * each with a label, a type, whether it is required, and which part of the
 * employee record its answer fills. Forms already sent keep their copy.
 */
export function JoiningTemplateEditor({
  open,
  template,
  copyFrom = null,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  /** Null creates a new form. */
  template: JoiningTemplate | null;
  /** A new form that starts as a copy of this one. */
  copyFrom?: JoiningTemplate | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const targets = useApiQuery<JoiningTarget[]>(open ? "/onboarding/joining-forms/targets" : null);
  const [draft, setDraft] = useState<Draft>({ name: "", intro: "", is_default: false, active: true, fields: [] });
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("edit");

  useEffect(() => {
    if (!open) return;
    setProblem(null);
    setView("edit");
    const source = template ?? copyFrom;
    setDraft(
      source
        ? {
            name: source.name,
            intro: source.intro ?? "",
            is_default: source.is_default,
            active: source.active,
            fields: source.fields.map((field) => ({ ...field, options: [...field.options] })),
          }
        : {
            name: "",
            intro: "",
            is_default: false,
            active: true,
            fields: [blankField("Personal details", new Set())],
          },
    );
  }, [open, template, copyFrom]);

  const byKey = useMemo(
    () => new Map((targets.data ?? []).map((target) => [target.key, target])),
    [targets.data],
  );
  const groups = useMemo(() => {
    const out = new Map<string, JoiningTarget[]>();
    for (const target of targets.data ?? []) {
      out.set(target.group, [...(out.get(target.group) ?? []), target]);
    }
    return [...out.entries()];
  }, [targets.data]);
  const usedTargets = new Set(
    draft.fields.filter((f) => f.saves_to && !byKey.get(f.saves_to)?.many).map((f) => f.saves_to as string),
  );
  const sections = bySection(draft.fields);

  const update = (index: number, change: Partial<JoiningField>) =>
    setDraft((current) => ({
      ...current,
      fields: current.fields.map((field, at) => (at === index ? { ...field, ...change } : field)),
    }));

  const move = (index: number, by: -1 | 1) =>
    setDraft((current) => {
      const fields = [...current.fields];
      const to = index + by;
      if (to < 0 || to >= fields.length) return current;
      const moving = fields[index];
      if (fields[to].section !== moving.section) {
        // At the edge of its section: it joins the neighbouring one instead.
        fields[index] = { ...moving, section: fields[to].section };
        return { ...current, fields };
      }
      [fields[index], fields[to]] = [fields[to], fields[index]];
      return { ...current, fields };
    });

  const addField = (section: string) =>
    setDraft((current) => {
      const taken = new Set(current.fields.map((f) => f.key));
      const lastInSection = current.fields.map((f) => f.section).lastIndexOf(section);
      const fields = [...current.fields];
      fields.splice(lastInSection + 1, 0, blankField(section, taken));
      return { ...current, fields };
    });

  const renameSection = (from: string, to: string) =>
    setDraft((current) => ({
      ...current,
      fields: current.fields.map((field) => (field.section === from ? { ...field, section: to } : field)),
    }));

  const save = async () => {
    const empty = draft.fields.findIndex((field) => !field.label.trim());
    if (!draft.name.trim()) {
      setProblem("Give the form a name.");
      return;
    }
    if (draft.fields.length === 0) {
      setProblem("Add at least one question.");
      return;
    }
    if (empty !== -1) {
      setProblem(`Question ${empty + 1} has no label.`);
      return;
    }
    const isFresh = (key: string) => /^question_\d+/.test(key);
    // Existing keys stay as they are; a new question's key follows its label.
    const taken = new Set(draft.fields.map((f) => f.key).filter((key) => !isFresh(key)));
    const fields = draft.fields.map((field) => {
      const fresh = isFresh(field.key);
      const key = fresh ? slug(field.label, taken) : field.key;
      if (fresh) taken.add(key);
      return { ...field, key, section: field.section.trim() || "Details" };
    });
    const body = {
      name: draft.name.trim(),
      intro: draft.intro.trim() || null,
      is_default: draft.is_default,
      active: draft.active,
      fields,
    };
    setSaving(true);
    setProblem(null);
    try {
      if (template) await put(`/onboarding/joining-forms/templates/${template.id}`, body);
      else await post("/onboarding/joining-forms/templates", body);
      toast.success(template ? "Saved. Forms already sent keep their questions." : "Joining form created.");
      onSaved();
      onOpenChange(false);
    } catch (caught) {
      setProblem(apiMessage(caught, "The joining form could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>{template ? `Edit “${template.name}”` : "New joining form"}</SheetTitle>
          <SheetDescription>
            The questions a new joiner answers from the link HR emails them. A question that fills a part of
            the record copies its answer there when they are added.
          </SheetDescription>
        </SheetHeader>

        <Tabs value={view} onValueChange={setView} className="gap-4 px-4">
          <TabsList>
            <TabsTrigger value="edit">
              <Pencil /> Questions
            </TabsTrigger>
            <TabsTrigger value="preview">
              <Eye /> Preview
            </TabsTrigger>
          </TabsList>

          <TabsContent value="edit" className="grid gap-5 pb-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField htmlFor="jf-name" label="Form name" required>
                <Input
                  id="jf-name"
                  value={draft.name}
                  maxLength={160}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
              </FormField>
              <div className="flex flex-wrap items-end gap-6 pb-2">
                <div className="flex items-center gap-2">
                  <Switch
                    id="jf-default"
                    checked={draft.is_default}
                    onCheckedChange={(on) => setDraft({ ...draft, is_default: on, active: on ? true : draft.active })}
                  />
                  <Label htmlFor="jf-default">Default form</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="jf-active"
                    checked={draft.active}
                    disabled={draft.is_default}
                    onCheckedChange={(on) => setDraft({ ...draft, active: on })}
                  />
                  <Label htmlFor="jf-active">In use</Label>
                </div>
              </div>
              <FormField
                htmlFor="jf-intro"
                label="Note at the top"
                optional
                hint="Greets the joiner above the first question."
                className="sm:col-span-2"
              >
                <Textarea
                  id="jf-intro"
                  rows={3}
                  maxLength={2000}
                  value={draft.intro}
                  onChange={(event) => setDraft({ ...draft, intro: event.target.value })}
                />
              </FormField>
            </div>

            {sections.map((group) => (
              <div
                key={`${group.section}:${draft.fields.indexOf(group.fields[0])}`}
                className="grid gap-3 rounded-xl border p-3"
              >
                <div className="flex items-center gap-2">
                  <Input
                    aria-label="Section name"
                    value={group.section}
                    maxLength={80}
                    className="h-9 font-semibold"
                    onChange={(event) => renameSection(group.section, event.target.value)}
                  />
                  <Badge variant="muted">{group.fields.length}</Badge>
                </div>
                {group.fields.map((field) => {
                  const index = draft.fields.indexOf(field);
                  const target = field.saves_to ? byKey.get(field.saves_to) : undefined;
                  return (
                    <div key={field.key} className="grid gap-2 rounded-lg bg-muted/40 p-3">
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                        <Input
                          aria-label={`Question ${index + 1}`}
                          placeholder="What to ask"
                          value={field.label}
                          maxLength={160}
                          onChange={(event) => update(index, { label: event.target.value })}
                        />
                        <div className="flex items-center gap-1">
                          <Button type="button" variant="ghost" size="icon" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                            <ArrowUp />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Move down"
                            disabled={index === draft.fields.length - 1}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${field.label || "question"}`}
                            onClick={() =>
                              setDraft((current) => ({ ...current, fields: current.fields.filter((_, at) => at !== index) }))
                            }
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-center">
                        <Select
                          value={field.saves_to ?? NOWHERE}
                          onValueChange={(value) => {
                            const chosen = value === NOWHERE ? undefined : byKey.get(value);
                            update(index, {
                              saves_to: chosen?.key ?? null,
                              type: chosen?.type ?? (field.saves_to ? "text" : field.type),
                              options: chosen?.options ?? (field.saves_to ? [] : field.options),
                              label: field.label || chosen?.label.replace(/^Document — /, "") || "",
                            });
                          }}
                        >
                          <SelectTrigger aria-label="Fills" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NOWHERE}>Kept with the form only</SelectItem>
                            {groups.map(([group, list]) => (
                              <SelectGroup key={group}>
                                <SelectLabel>{group}</SelectLabel>
                                {list.map((option) => (
                                  <SelectItem
                                    key={option.key}
                                    value={option.key}
                                    disabled={usedTargets.has(option.key) && option.key !== field.saves_to}
                                  >
                                    Fills: {option.label}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select
                          value={field.type}
                          disabled={Boolean(target)}
                          onValueChange={(value) =>
                            update(index, {
                              type: value as JoiningFieldType,
                              options: value === "choice" ? (field.options.length ? field.options : ["", ""]) : [],
                            })
                          }
                        >
                          <SelectTrigger aria-label="Answer type" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {FREE_TYPES.map((kind) => (
                              <SelectItem key={kind} value={kind}>
                                {FIELD_TYPE_LABEL[kind]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <div className="flex items-center gap-2">
                          <Switch
                            id={`jf-req-${field.key}`}
                            checked={field.required}
                            onCheckedChange={(on) => update(index, { required: on })}
                          />
                          <Label htmlFor={`jf-req-${field.key}`}>Required</Label>
                        </div>
                      </div>
                      {field.type === "choice" && !target && (
                        <FormField htmlFor={`jf-opt-${field.key}`} label="Options" hint="Separate them with commas.">
                          <Input
                            id={`jf-opt-${field.key}`}
                            value={field.options.join(", ")}
                            maxLength={1500}
                            onChange={(event) => update(index, { options: event.target.value.split(",").map((o) => o.trimStart()) })}
                          />
                        </FormField>
                      )}
                      {target?.options.length ? (
                        <p className="text-xs text-muted-foreground">Choices: {target.options.join(", ")}</p>
                      ) : null}
                      <Input
                        aria-label="Help text"
                        placeholder="Help text under the question (optional)"
                        value={field.help ?? ""}
                        maxLength={300}
                        onChange={(event) => update(index, { help: event.target.value || null })}
                      />
                    </div>
                  );
                })}
                <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => addField(group.section)}>
                  <Plus /> Add a question here
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              onClick={() => {
                const taken = new Set(draft.fields.map((f) => f.key));
                let name = "New section";
                for (let n = 2; draft.fields.some((f) => f.section === name); n += 1) name = `New section ${n}`;
                setDraft({ ...draft, fields: [...draft.fields, blankField(name, taken)] });
              }}
            >
              <Plus /> Add a section
            </Button>
          </TabsContent>

          <TabsContent value="preview" className="grid gap-6 pb-4">
            <p className="text-sm text-muted-foreground whitespace-pre-line">{draft.intro || "No note at the top."}</p>
            {sections.map((group) => (
              <section key={`${group.section}:${draft.fields.indexOf(group.fields[0])}`} className="grid gap-3">
                <h3 className="border-b pb-1 text-sm font-semibold">{group.section}</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {group.fields.map((field) => (
                    <JoiningFieldInput
                      key={field.key}
                      field={{ ...field, label: field.label || "(no label yet)", options: field.options.filter(Boolean) }}
                      value={undefined}
                      disabled
                      onValue={() => undefined}
                    />
                  ))}
                </div>
              </section>
            ))}
          </TabsContent>
        </Tabs>

        <SheetFooter className="flex-col gap-2 border-t sm:flex-row sm:items-center sm:justify-between">
          {problem ? <p className="text-sm text-destructive">{problem}</p> : <span className="text-xs text-muted-foreground">{draft.fields.length} questions</span>}
          <Button variant="accent" disabled={saving} onClick={() => void save()}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            Save form
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
