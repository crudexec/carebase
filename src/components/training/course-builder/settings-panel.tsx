"use client";

import { useState } from "react";
import { Loader2, Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import type { TrainingCategory } from "@prisma/client";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { CATEGORY_OPTIONS, ROLE_OPTIONS, formatMinutes, type Course } from "./shared";

const RENEWAL_PRESETS = [6, 12, 24, 36];

export function SettingsPanel({
  course,
  lessonMinutes,
  onSaved,
}: {
  course: Course;
  /** Sum of lesson estimates, offered as the course duration. */
  lessonMinutes: number;
  onSaved: (course: Course) => void;
}) {
  const [draft, setDraft] = useState(course);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [objective, setObjective] = useState("");

  function update(patch: Partial<Course>) {
    setDraft((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  }

  function addObjective() {
    const text = objective.trim();
    if (!text) return;
    update({ learningObjectives: [...draft.learningObjectives, text] });
    setObjective("");
  }

  async function save() {
    if (!draft.title.trim()) {
      toast.error("The course needs a title");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/training/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title.trim(),
          description: draft.description?.trim() ?? "",
          category: draft.category,
          durationMinutes: Math.max(1, Math.round(draft.durationMinutes)),
          ceuCredits: draft.ceuCredits,
          contactHours: draft.contactHours,
          learningObjectives: draft.learningObjectives,
          isRecurring: draft.isRecurring,
          recurrenceMonths: draft.isRecurring ? draft.recurrenceMonths ?? 12 : null,
          requiredForRoles: draft.requiredForRoles,
          requiredForNewHires: draft.requiredForNewHires,
          newHireDueDays: draft.requiredForNewHires ? draft.newHireDueDays ?? 30 : null,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to save settings");
      }
      setDirty(false);
      onSaved({ ...draft, title: draft.title.trim() });
      toast.success("Course settings saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Section title="Course details" description="What staff see before they start.">
        <Field label="Title" htmlFor="course-title">
          <Input id="course-title" value={draft.title} onChange={(event) => update({ title: event.target.value })} />
        </Field>
        <Field label="Description" htmlFor="course-description">
          <Textarea
            id="course-description"
            value={draft.description ?? ""}
            onChange={(event) => update({ description: event.target.value })}
            placeholder="One or two sentences on what this course covers"
            rows={3}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="course-category">
            <Select
              id="course-category"
              value={draft.category}
              onChange={(event) => update({ category: event.target.value as TrainingCategory })}
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Duration (minutes)" htmlFor="course-duration">
            <Input
              id="course-duration"
              type="number"
              min={1}
              value={draft.durationMinutes || ""}
              onChange={(event) => update({ durationMinutes: Number(event.target.value) })}
            />
            {lessonMinutes > 0 && lessonMinutes !== draft.durationMinutes && (
              <button
                type="button"
                onClick={() => update({ durationMinutes: lessonMinutes })}
                className="text-xs font-medium text-primary hover:underline"
              >
                Lessons add up to {formatMinutes(lessonMinutes)}. Use that
              </button>
            )}
          </Field>
          <Field label="CEU credits" htmlFor="course-ceu">
            <Input
              id="course-ceu"
              type="number"
              min={0}
              step={0.5}
              value={draft.ceuCredits}
              onChange={(event) => update({ ceuCredits: Math.max(0, Number(event.target.value)) })}
            />
          </Field>
          <Field label="Contact hours" htmlFor="course-hours">
            <Input
              id="course-hours"
              type="number"
              min={0}
              step={0.5}
              value={draft.contactHours}
              onChange={(event) => update({ contactHours: Math.max(0, Number(event.target.value)) })}
            />
          </Field>
        </div>
      </Section>

      <Section title="Learning objectives" description="Listed on the course page so staff know what they will learn.">
        {draft.learningObjectives.length > 0 && (
          <ul className="space-y-1.5">
            {draft.learningObjectives.map((item, index) => (
              <li key={`${item}-${index}`} className="flex items-start gap-2 rounded-lg bg-background-secondary px-3 py-2 text-sm">
                <span className="mt-0.5 text-foreground-tertiary">{index + 1}.</span>
                <span className="flex-1">{item}</span>
                <button
                  type="button"
                  aria-label={`Remove objective ${index + 1}`}
                  onClick={() => update({ learningObjectives: draft.learningObjectives.filter((_, i) => i !== index) })}
                  className="rounded p-0.5 text-foreground-tertiary hover:text-error"
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Input
            value={objective}
            onChange={(event) => setObjective(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addObjective();
              }
            }}
            placeholder="e.g. Identify the five moments for hand hygiene"
            aria-label="New learning objective"
          />
          <Button type="button" variant="secondary" onClick={addObjective} disabled={!objective.trim()}>
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </div>
      </Section>

      <Section title="Who must take it" description="Used for compliance tracking and new-hire onboarding.">
        <div>
          <p className="mb-2 text-sm font-medium">Required for roles</p>
          <div className="flex flex-wrap gap-2">
            {ROLE_OPTIONS.map((role) => {
              const selected = draft.requiredForRoles.includes(role.value);
              return (
                <button
                  key={role.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => update({
                    requiredForRoles: selected
                      ? draft.requiredForRoles.filter((item) => item !== role.value)
                      : [...draft.requiredForRoles, role.value],
                  })}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                    selected
                      ? "border-primary bg-primary text-white"
                      : "border-border bg-white text-foreground-secondary hover:border-primary hover:text-primary"
                  )}
                >
                  {role.label}
                </button>
              );
            })}
          </div>
        </div>

        <ToggleRow
          id="new-hires"
          label="Required for new hires"
          description="New staff are expected to complete this during onboarding."
          checked={draft.requiredForNewHires}
          onChange={(checked) => update({ requiredForNewHires: checked, newHireDueDays: draft.newHireDueDays ?? 30 })}
        >
          <div className="flex items-center gap-2 text-sm">
            Due within
            <Input
              type="number"
              min={1}
              aria-label="Days after hire"
              value={draft.newHireDueDays ?? 30}
              onChange={(event) => update({ newHireDueDays: Math.max(1, Number(event.target.value)) })}
              className="w-20"
            />
            days of their start date
          </div>
        </ToggleRow>

        <ToggleRow
          id="recurring"
          label="Needs renewing"
          description="Certificates expire and staff retake the course on a schedule."
          checked={draft.isRecurring}
          onChange={(checked) => update({ isRecurring: checked, recurrenceMonths: draft.recurrenceMonths ?? 12 })}
        >
          <div className="flex flex-wrap items-center gap-2 text-sm">
            Every
            {RENEWAL_PRESETS.map((months) => (
              <button
                key={months}
                type="button"
                aria-pressed={draft.recurrenceMonths === months}
                onClick={() => update({ recurrenceMonths: months })}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
                  draft.recurrenceMonths === months
                    ? "border-primary bg-primary text-white"
                    : "border-border bg-white text-foreground-secondary hover:border-primary hover:text-primary"
                )}
              >
                {months} months
              </button>
            ))}
          </div>
        </ToggleRow>
      </Section>

      <div className="sticky bottom-4 flex items-center justify-end gap-3 rounded-xl border bg-white px-4 py-3 shadow-sm">
        {dirty && <span className="text-sm text-foreground-secondary">You have unsaved changes</span>}
        <Button onClick={save} disabled={saving || !dirty}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Save settings
        </Button>
      </div>
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-white">
      <div className="border-b px-5 py-3.5">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-foreground-secondary">{description}</p>
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
      {children}
    </div>
  );
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
  children,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-start justify-between gap-4">
        <label htmlFor={id} className="cursor-pointer">
          <span className="block text-sm font-medium">{label}</span>
          <span className="block text-sm text-foreground-secondary">{description}</span>
        </label>
        <Switch id={id} size="md" checked={checked} onCheckedChange={onChange} />
      </div>
      {checked && <div className="mt-3 border-t pt-3">{children}</div>}
    </div>
  );
}
