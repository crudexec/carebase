"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { TrainingCategory } from "@prisma/client";
import {
  ArrowRight,
  Award,
  BookOpen,
  ClipboardList,
  Compass,
  Cpu,
  FileText,
  Flame,
  HeartPulse,
  Layers,
  Loader2,
  Scale,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb, Button, Input, Textarea } from "@/components/ui";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { CATEGORY_OPTIONS } from "@/components/training/course-builder/shared";

const CATEGORY_ICONS: Record<TrainingCategory, LucideIcon> = {
  ORIENTATION: Compass,
  CLINICAL_SKILLS: Stethoscope,
  SAFETY: ShieldCheck,
  COMPLIANCE: Scale,
  INFECTION_CONTROL: Sparkles,
  PATIENT_RIGHTS: Users,
  DOCUMENTATION: ClipboardList,
  EMERGENCY_PROCEDURES: Flame,
  SPECIALTY_CARE: HeartPulse,
  PROFESSIONAL_DEVELOPMENT: TrendingUp,
  LEADERSHIP: Award,
  TECHNOLOGY: Cpu,
};

const OUTLINES: { id: string; label: string; description: string; modules: string[] }[] = [
  {
    id: "blank",
    label: "Blank course",
    description: "Start empty and build your own structure.",
    modules: [],
  },
  {
    id: "standard",
    label: "Standard course",
    description: "A simple three-part structure that suits most topics.",
    modules: ["Introduction", "Core content", "Summary and review"],
  },
  {
    id: "policy",
    label: "Policy or procedure",
    description: "For rolling out a policy staff must follow.",
    modules: ["Why it matters", "The policy", "Putting it into practice"],
  },
];

export default function NewCoursePage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TrainingCategory>("ORIENTATION");
  const [outlineId, setOutlineId] = useState("standard");
  const [requiredForNewHires, setRequiredForNewHires] = useState(false);
  const [renewsAnnually, setRenewsAnnually] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [titleTouched, setTitleTouched] = useState(false);

  const outline = OUTLINES.find((item) => item.id === outlineId) ?? OUTLINES[0];
  const categoryLabel = CATEGORY_OPTIONS.find((item) => item.value === category)?.label;
  const CategoryIcon = CATEGORY_ICONS[category];
  const titleMissing = !title.trim();

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setTitleTouched(true);
    if (titleMissing) return;

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/training/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          category,
          format: "ONLINE_SELF_PACED",
          durationMinutes: 30,
          requiredForNewHires,
          newHireDueDays: requiredForNewHires ? 30 : undefined,
          isRecurring: renewsAnnually,
          recurrenceMonths: renewsAnnually ? 12 : undefined,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to create course");
      }
      const course = await response.json();

      // Modules are created in order so they keep the outline's sequence.
      let outlineFailed = false;
      for (const moduleTitle of outline.modules) {
        const moduleResponse = await fetch(`/api/training/courses/${course.id}/modules`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: moduleTitle }),
        });
        if (!moduleResponse.ok) outlineFailed = true;
      }

      if (outlineFailed) {
        toast.warning("Course created, but some starter modules could not be added");
      } else {
        toast.success("Course created. Now add your lessons");
      }
      router.push(`/training/courses/${course.id}/edit`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create course");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Breadcrumb items={[{ label: "Training", href: "/training" }, { label: "New course" }]} />

      <div>
        <h1 className="text-2xl font-bold">Create a course</h1>
        <p className="mt-1 text-foreground-secondary">
          Start with the basics. You&apos;ll add lessons, video and a quiz in the next step, and can change anything later.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
        <div className="space-y-6">
          <section className="space-y-4 rounded-xl border bg-white p-5">
            <div className="space-y-1.5">
              <label htmlFor="title" className="text-sm font-medium">Course title</label>
              <Input
                id="title"
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onBlur={() => setTitleTouched(true)}
                placeholder="e.g. Infection Prevention and Control"
                error={titleTouched && titleMissing}
                aria-invalid={titleTouched && titleMissing}
                className="h-11 text-base"
              />
              {titleTouched && titleMissing && (
                <p className="text-xs text-error">Give the course a title to continue.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="description" className="text-sm font-medium">
                Short description <span className="font-normal text-foreground-tertiary">(optional)</span>
              </label>
              <Textarea
                id="description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What will staff learn, and why does it matter?"
                rows={2}
              />
            </div>
          </section>

          <section className="rounded-xl border bg-white p-5">
            <h2 className="text-sm font-medium">Category</h2>
            <div role="radiogroup" aria-label="Category" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATEGORY_OPTIONS.map((option) => {
                const Icon = CATEGORY_ICONS[option.value];
                const selected = category === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setCategory(option.value)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                      selected
                        ? "border-primary bg-primary-light/60 text-foreground ring-1 ring-primary"
                        : "text-foreground-secondary hover:border-primary/50 hover:text-foreground"
                    )}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0", selected ? "text-primary" : "text-foreground-tertiary")} />
                    <span className="min-w-0 leading-tight">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border bg-white p-5">
            <h2 className="text-sm font-medium">Starting outline</h2>
            <div role="radiogroup" aria-label="Starting outline" className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {OUTLINES.map((item) => {
                const selected = outlineId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setOutlineId(item.id)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-colors",
                      selected ? "border-primary bg-primary-light/60 ring-1 ring-primary" : "hover:border-primary/50"
                    )}
                  >
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className="mt-0.5 block text-xs text-foreground-secondary">{item.description}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="divide-y rounded-xl border bg-white">
            <div className="flex items-center justify-between gap-4 p-4">
              <label htmlFor="new-hires" className="cursor-pointer">
                <span className="block text-sm font-medium">Required for new hires</span>
                <span className="block text-sm text-foreground-secondary">Due within 30 days of their start date.</span>
              </label>
              <Switch id="new-hires" size="md" checked={requiredForNewHires} onCheckedChange={setRequiredForNewHires} />
            </div>
            <div className="flex items-center justify-between gap-4 p-4">
              <label htmlFor="renews" className="cursor-pointer">
                <span className="block text-sm font-medium">Renews every year</span>
                <span className="block text-sm text-foreground-secondary">Certificates expire after 12 months.</span>
              </label>
              <Switch id="renews" size="md" checked={renewsAnnually} onCheckedChange={setRenewsAnnually} />
            </div>
          </section>
        </div>

        {/* Live preview */}
        <aside className="space-y-4 lg:sticky lg:top-4">
          <div className="rounded-xl border bg-white p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-foreground-tertiary">How staff will see it</p>
            <div className="mt-3 rounded-lg border p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-0.5 text-xs font-medium text-primary-hover">
                  <CategoryIcon className="h-3 w-3" />
                  {categoryLabel}
                </span>
                {requiredForNewHires && (
                  <span className="rounded-full bg-warning-light px-2 py-0.5 text-xs font-medium text-warning-hover">Required</span>
                )}
              </div>
              <p className={cn("mt-2.5 font-semibold leading-snug", titleMissing && "text-foreground-tertiary")}>
                {title.trim() || "Your course title"}
              </p>
              <p className="mt-1 line-clamp-3 text-sm text-foreground-secondary">
                {description.trim() || "A short description helps staff know what to expect."}
              </p>
              {renewsAnnually && (
                <p className="mt-2.5 flex items-center gap-1.5 text-xs text-foreground-tertiary">
                  <Award className="h-3.5 w-3.5" />
                  Certificate valid for 12 months
                </p>
              )}
            </div>

            <p className="mt-4 text-xs font-medium uppercase tracking-wide text-foreground-tertiary">Outline</p>
            {outline.modules.length > 0 ? (
              <ol className="mt-2 space-y-1.5">
                {outline.modules.map((moduleTitle, index) => (
                  <li key={moduleTitle} className="flex items-center gap-2 rounded-md bg-background-secondary px-3 py-2 text-sm">
                    <Layers className="h-4 w-4 text-foreground-tertiary" />
                    <span className="text-foreground-tertiary">{index + 1}.</span>
                    {moduleTitle}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 flex items-center gap-2 rounded-md bg-background-secondary px-3 py-2 text-sm text-foreground-secondary">
                <FileText className="h-4 w-4 text-foreground-tertiary" />
                You&apos;ll add modules and lessons next.
              </p>
            )}
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Creating…</>
            ) : (
              <><BookOpen className="h-4 w-4 mr-2" /> Create and add lessons <ArrowRight className="h-4 w-4 ml-2" /></>
            )}
          </Button>
          <Button type="button" variant="ghost" className="w-full" asChild>
            <Link href="/training">Cancel</Link>
          </Button>
        </aside>
      </form>
    </div>
  );
}
