"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { Button, ConfirmDeleteModal, Input, Select } from "@/components/ui";
import { cn } from "@/lib/utils";
import { RichTextEditor } from "./rich-text-editor";
import { VideoPreview } from "./video-preview";
import {
  countWords,
  formatMinutes,
  isValidUrl,
  type CourseModule,
  type Lesson,
} from "./shared";

type SaveState = "idle" | "saving" | "saved" | "error";
type LessonPatch = Partial<Pick<Lesson, "title" | "content" | "videoUrl" | "estimatedMinutes">>;

const AUTOSAVE_DELAY_MS = 700;

async function request(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Something went wrong");
  }
  return response.json().catch(() => ({}));
}

function isLessonEmpty(lesson: Lesson) {
  return countWords(lesson.content) === 0 && !lesson.videoUrl;
}

export function ContentBuilder({
  courseId,
  modules,
  setModules,
  looseLessons,
  setLooseLessons,
}: {
  courseId: string;
  modules: CourseModule[];
  setModules: React.Dispatch<React.SetStateAction<CourseModule[]>>;
  looseLessons: Lesson[];
  setLooseLessons: React.Dispatch<React.SetStateAction<Lesson[]>>;
}) {
  const base = `/api/training/courses/${courseId}`;
  const [selectedId, setSelectedId] = useState<string | null>(
    () => modules.flatMap((module) => module.lessons)[0]?.id ?? looseLessons[0]?.id ?? null
  );
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [moduleToDelete, setModuleToDelete] = useState<CourseModule | null>(null);
  const [lessonToDelete, setLessonToDelete] = useState<Lesson | null>(null);

  const pending = useRef(new Map<string, { patch: LessonPatch; timer: ReturnType<typeof setTimeout> }>());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const allLessons = useMemo(
    () => [...modules.flatMap((module) => module.lessons), ...looseLessons],
    [modules, looseLessons]
  );
  const selectedLesson = allLessons.find((lesson) => lesson.id === selectedId) ?? null;

  const updateLessonLocal = useCallback((lessonId: string, patch: Partial<Lesson>) => {
    const apply = (lesson: Lesson) => (lesson.id === lessonId ? { ...lesson, ...patch } : lesson);
    setModules((prev) => prev.map((module) => ({ ...module, lessons: module.lessons.map(apply) })));
    setLooseLessons((prev) => prev.map(apply));
  }, [setModules, setLooseLessons]);

  // ---- Lesson autosave -------------------------------------------------

  const flush = useCallback(async (lessonId: string, keepalive = false) => {
    const entry = pending.current.get(lessonId);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.current.delete(lessonId);

    // Only send fields the API will accept; invalid ones stay local until fixed.
    const body: Record<string, unknown> = {};
    const { patch } = entry;
    if (patch.title !== undefined && patch.title.trim()) body.title = patch.title.trim();
    if (patch.content !== undefined) body.content = patch.content || "<p></p>";
    if (patch.estimatedMinutes !== undefined && patch.estimatedMinutes >= 1) {
      body.estimatedMinutes = Math.round(patch.estimatedMinutes);
    }
    if (patch.videoUrl !== undefined && (patch.videoUrl === null || isValidUrl(patch.videoUrl))) {
      body.videoUrl = patch.videoUrl;
    }
    if (Object.keys(body).length === 0) {
      if (pending.current.size === 0) setSaveState("idle");
      return;
    }

    try {
      const response = await fetch(`${base}/lessons/${lessonId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive,
      });
      if (!response.ok) throw new Error("Save failed");
      if (pending.current.size === 0) setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }, [base]);

  const patchLesson = useCallback((lessonId: string, patch: LessonPatch) => {
    updateLessonLocal(lessonId, patch);
    const existing = pending.current.get(lessonId);
    if (existing) clearTimeout(existing.timer);
    pending.current.set(lessonId, {
      patch: { ...existing?.patch, ...patch },
      timer: setTimeout(() => flush(lessonId), AUTOSAVE_DELAY_MS),
    });
    setSaveState("saving");
  }, [flush, updateLessonLocal]);

  // Don't lose the last keystrokes when leaving the page or tab.
  useEffect(() => {
    const queue = pending.current;
    const flushAll = () => {
      for (const lessonId of Array.from(queue.keys())) flush(lessonId, true);
    };
    window.addEventListener("beforeunload", flushAll);
    return () => {
      window.removeEventListener("beforeunload", flushAll);
      flushAll();
    };
  }, [flush]);

  // ---- Modules ---------------------------------------------------------

  async function addModule(title: string) {
    try {
      const created = await request(`${base}/modules`, "POST", { title });
      setModules((prev) => [...prev, { ...created, lessons: [] }]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add module");
    }
  }

  async function renameModule(moduleId: string, title: string) {
    const previous = modules;
    setModules((prev) => prev.map((module) => (module.id === moduleId ? { ...module, title } : module)));
    try {
      await request(`${base}/modules/${moduleId}`, "PATCH", { title });
    } catch {
      setModules(previous);
      toast.error("Failed to rename module");
    }
  }

  async function deleteModule(module: CourseModule) {
    try {
      await request(`${base}/modules/${module.id}`, "DELETE");
      // The API keeps a deleted module's lessons and detaches them.
      setLooseLessons((prev) => [
        ...prev,
        ...module.lessons.map((lesson) => ({ ...lesson, moduleId: null })),
      ]);
      setModules((prev) => prev.filter((item) => item.id !== module.id));
      toast.success("Module deleted");
    } catch {
      toast.error("Failed to delete module");
    }
  }

  async function reorderModules(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = modules.findIndex((module) => module.id === active.id);
    const newIndex = modules.findIndex((module) => module.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const previous = modules;
    const next = arrayMove(modules, oldIndex, newIndex).map((module, index) => ({ ...module, orderIndex: index }));
    setModules(next);
    try {
      await Promise.all(
        next
          .filter((module) => previous.find((item) => item.id === module.id)?.orderIndex !== module.orderIndex)
          .map((module) => request(`${base}/modules/${module.id}`, "PATCH", { orderIndex: module.orderIndex }))
      );
    } catch {
      setModules(previous);
      toast.error("Failed to reorder modules");
    }
  }

  // ---- Lessons ---------------------------------------------------------

  function setContainerLessons(moduleId: string | null, update: (lessons: Lesson[]) => Lesson[]) {
    if (moduleId) {
      setModules((prev) => prev.map((module) => (
        module.id === moduleId ? { ...module, lessons: update(module.lessons) } : module
      )));
    } else {
      setLooseLessons(update);
    }
  }

  async function addLesson(moduleId: string | null, title: string) {
    try {
      const created: Lesson = await request(`${base}/lessons`, "POST", {
        title,
        content: "<p></p>",
        moduleId,
        estimatedMinutes: 5,
      });
      const lesson = { ...created, content: "" };
      setContainerLessons(moduleId, (lessons) => [...lessons, lesson]);
      setSelectedId(lesson.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add lesson");
    }
  }

  async function reorderLessons(moduleId: string | null, event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const lessons = moduleId
      ? modules.find((module) => module.id === moduleId)?.lessons ?? []
      : looseLessons;
    const oldIndex = lessons.findIndex((lesson) => lesson.id === active.id);
    const newIndex = lessons.findIndex((lesson) => lesson.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const next = arrayMove(lessons, oldIndex, newIndex).map((lesson, index) => ({ ...lesson, orderIndex: index }));
    setContainerLessons(moduleId, () => next);
    try {
      await Promise.all(
        next
          .filter((lesson) => lessons.find((item) => item.id === lesson.id)?.orderIndex !== lesson.orderIndex)
          .map((lesson) => request(`${base}/lessons/${lesson.id}`, "PATCH", { orderIndex: lesson.orderIndex }))
      );
    } catch {
      setContainerLessons(moduleId, () => lessons);
      toast.error("Failed to reorder lessons");
    }
  }

  async function moveLesson(lesson: Lesson, targetModuleId: string | null) {
    if (lesson.moduleId === targetModuleId) return;
    const targetLength = targetModuleId
      ? modules.find((module) => module.id === targetModuleId)?.lessons.length ?? 0
      : looseLessons.length;
    const moved = { ...lesson, moduleId: targetModuleId, orderIndex: targetLength };

    setContainerLessons(lesson.moduleId, (lessons) => lessons.filter((item) => item.id !== lesson.id));
    setContainerLessons(targetModuleId, (lessons) => [...lessons, moved]);
    try {
      await request(`${base}/lessons/${lesson.id}`, "PATCH", {
        moduleId: targetModuleId,
        orderIndex: targetLength,
      });
    } catch {
      setContainerLessons(targetModuleId, (lessons) => lessons.filter((item) => item.id !== lesson.id));
      setContainerLessons(lesson.moduleId, (lessons) => [...lessons, lesson].sort((a, b) => a.orderIndex - b.orderIndex));
      toast.error("Failed to move lesson");
    }
  }

  async function deleteLesson(lesson: Lesson) {
    const entry = pending.current.get(lesson.id);
    if (entry) {
      clearTimeout(entry.timer);
      pending.current.delete(lesson.id);
    }
    try {
      await request(`${base}/lessons/${lesson.id}`, "DELETE");
      setContainerLessons(lesson.moduleId, (lessons) => lessons.filter((item) => item.id !== lesson.id));
      if (selectedId === lesson.id) {
        setSelectedId(allLessons.find((item) => item.id !== lesson.id)?.id ?? null);
      }
      toast.success("Lesson deleted");
    } catch {
      toast.error("Failed to delete lesson");
    }
  }

  const isEmptyCourse = modules.length === 0 && looseLessons.length === 0;
  const totalMinutes = allLessons.reduce((sum, lesson) => sum + lesson.estimatedMinutes, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">
      {/* Outline */}
      <aside className="rounded-xl border bg-white lg:sticky lg:top-4">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-semibold">Course outline</h2>
          <span className="text-xs text-foreground-tertiary">
            {allLessons.length} {allLessons.length === 1 ? "lesson" : "lessons"}
            {totalMinutes > 0 && ` · ${formatMinutes(totalMinutes)}`}
          </span>
        </div>

        <div className="space-y-3 p-3 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
          {isEmptyCourse && (
            <p className="px-1 text-sm text-foreground-secondary">
              Group lessons into modules, or add lessons straight to the course.
            </p>
          )}

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reorderModules}>
            <SortableContext items={modules.map((module) => module.id)} strategy={verticalListSortingStrategy}>
              {modules.map((module, index) => (
                <ModuleCard
                  key={module.id}
                  module={module}
                  index={index}
                  selectedId={selectedId}
                  sensors={sensors}
                  onSelect={setSelectedId}
                  onRename={(title) => renameModule(module.id, title)}
                  onDelete={() => setModuleToDelete(module)}
                  onAddLesson={(title) => addLesson(module.id, title)}
                  onReorderLessons={(event) => reorderLessons(module.id, event)}
                />
              ))}
            </SortableContext>
          </DndContext>

          {(looseLessons.length > 0 || modules.length === 0) && (
            <div className="rounded-lg border border-dashed">
              {modules.length > 0 && (
                <p className="px-3 pt-2.5 text-xs font-medium uppercase tracking-wide text-foreground-tertiary">
                  Standalone lessons
                </p>
              )}
              <div className="p-1.5">
                <LessonList
                  lessons={looseLessons}
                  selectedId={selectedId}
                  sensors={sensors}
                  onSelect={setSelectedId}
                  onReorder={(event) => reorderLessons(null, event)}
                />
                <InlineAdd label="Add lesson" placeholder="Lesson title" onAdd={(title) => addLesson(null, title)} />
              </div>
            </div>
          )}

          <InlineAdd
            label="Add module"
            placeholder="Module title, e.g. Introduction"
            onAdd={addModule}
            variant="module"
          />
        </div>
      </aside>

      {/* Editor */}
      <section className="min-w-0">
        {selectedLesson ? (
          <LessonEditor
            key={selectedLesson.id}
            lesson={selectedLesson}
            modules={modules}
            saveState={saveState}
            onPatch={(patch) => patchLesson(selectedLesson.id, patch)}
            onMove={(moduleId) => moveLesson(selectedLesson, moduleId)}
            onDelete={() => setLessonToDelete(selectedLesson)}
          />
        ) : (
          <div className="rounded-xl border border-dashed bg-white px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-light">
              <BookOpen className="h-6 w-6 text-primary" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">
              {isEmptyCourse ? "Add your first lesson" : "Pick a lesson to edit"}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-foreground-secondary">
              {isEmptyCourse
                ? "Type a lesson title in the outline and press Enter. You can write the content, add a video, and reorder things afterwards."
                : "Select a lesson in the outline, or add a new one to a module."}
            </p>
          </div>
        )}
      </section>

      <ConfirmDeleteModal
        isOpen={!!moduleToDelete}
        onClose={() => setModuleToDelete(null)}
        onConfirm={async () => {
          if (moduleToDelete) await deleteModule(moduleToDelete);
        }}
        title="Delete module"
        description={
          moduleToDelete?.lessons.length
            ? "Its lessons are kept and moved to Standalone lessons."
            : "This module has no lessons."
        }
        itemName={moduleToDelete?.title}
      />
      <ConfirmDeleteModal
        isOpen={!!lessonToDelete}
        onClose={() => setLessonToDelete(null)}
        onConfirm={async () => {
          if (lessonToDelete) await deleteLesson(lessonToDelete);
        }}
        title="Delete lesson"
        description="The lesson content and any learner progress on it will be removed."
        itemName={lessonToDelete?.title}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------

function ModuleCard({
  module,
  index,
  selectedId,
  sensors,
  onSelect,
  onRename,
  onDelete,
  onAddLesson,
  onReorderLessons,
}: {
  module: CourseModule;
  index: number;
  selectedId: string | null;
  sensors: ReturnType<typeof useSensors>;
  onSelect: (lessonId: string) => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  onAddLesson: (title: string) => Promise<void>;
  onReorderLessons: (event: DragEndEvent) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: module.id });
  const [open, setOpen] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(module.title);

  function commitRename() {
    setRenaming(false);
    const title = draftTitle.trim();
    if (title && title !== module.title) onRename(title);
    else setDraftTitle(module.title);
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("rounded-lg border bg-white", isDragging && "relative z-10 shadow-lg ring-2 ring-primary/30")}
    >
      <div className="group flex items-center gap-1 rounded-t-lg bg-background-secondary/70 px-1.5 py-2">
        <button
          type="button"
          className="cursor-grab touch-none rounded p-1 text-foreground-tertiary hover:text-foreground active:cursor-grabbing"
          aria-label={`Reorder module ${module.title}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="rounded p-0.5 text-foreground-secondary hover:text-foreground"
          aria-label={open ? "Collapse module" : "Expand module"}
        >
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        {renaming ? (
          <input
            autoFocus
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            onBlur={commitRename}
            onKeyDown={(event) => {
              if (event.key === "Enter") commitRename();
              if (event.key === "Escape") {
                setDraftTitle(module.title);
                setRenaming(false);
              }
            }}
            className="h-7 min-w-0 flex-1 rounded border border-primary bg-white px-2 text-sm font-medium focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onDoubleClick={() => setRenaming(true)}
            onClick={() => setOpen(!open)}
            className="min-w-0 flex-1 text-left"
            title="Double-click to rename"
          >
            <span className="block truncate text-sm font-semibold">
              <span className="text-foreground-tertiary font-medium">{index + 1}.</span> {module.title}
            </span>
          </button>
        )}

        <span className="shrink-0 px-1 text-xs text-foreground-tertiary group-hover:hidden group-focus-within:hidden">
          {module.lessons.length}
        </span>
        <div className="hidden shrink-0 items-center group-hover:flex group-focus-within:flex">
          <button
            type="button"
            onClick={() => setRenaming(true)}
            className="rounded p-1 text-foreground-tertiary hover:bg-white hover:text-foreground"
            aria-label="Rename module"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded p-1 text-foreground-tertiary hover:bg-error/10 hover:text-error"
            aria-label="Delete module"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {open && (
        <div className="p-1.5">
          <LessonList
            lessons={module.lessons}
            selectedId={selectedId}
            sensors={sensors}
            onSelect={onSelect}
            onReorder={onReorderLessons}
          />
          <InlineAdd label="Add lesson" placeholder="Lesson title" onAdd={onAddLesson} />
        </div>
      )}
    </div>
  );
}

function LessonList({
  lessons,
  selectedId,
  sensors,
  onSelect,
  onReorder,
}: {
  lessons: Lesson[];
  selectedId: string | null;
  sensors: ReturnType<typeof useSensors>;
  onSelect: (lessonId: string) => void;
  onReorder: (event: DragEndEvent) => void;
}) {
  if (lessons.length === 0) return null;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onReorder}>
      <SortableContext items={lessons.map((lesson) => lesson.id)} strategy={verticalListSortingStrategy}>
        <ul className="space-y-0.5">
          {lessons.map((lesson) => (
            <LessonRow
              key={lesson.id}
              lesson={lesson}
              selected={lesson.id === selectedId}
              onSelect={() => onSelect(lesson.id)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function LessonRow({
  lesson,
  selected,
  onSelect,
}: {
  lesson: Lesson;
  selected: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lesson.id });
  const empty = isLessonEmpty(lesson);
  const Icon = lesson.videoUrl ? Video : FileText;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group flex items-center rounded-md",
        selected ? "bg-primary-light" : "hover:bg-background-secondary",
        isDragging && "relative z-10 bg-white shadow-md ring-1 ring-primary/30"
      )}
    >
      <button
        type="button"
        className="cursor-grab touch-none py-2 pl-1 text-foreground-tertiary opacity-0 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
        aria-label={`Reorder lesson ${lesson.title}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 py-2 pl-1 pr-2 text-left"
      >
        <Icon className={cn("h-4 w-4 shrink-0", selected ? "text-primary" : "text-foreground-tertiary")} />
        <span className={cn("min-w-0 flex-1 truncate text-sm", selected && "font-medium")}>
          {lesson.title || "Untitled lesson"}
        </span>
        {empty ? (
          <span className="shrink-0 rounded-full bg-warning-light px-1.5 py-0.5 text-[11px] font-medium text-warning-hover">
            Empty
          </span>
        ) : (
          <span className="shrink-0 text-xs text-foreground-tertiary">{lesson.estimatedMinutes}m</span>
        )}
      </button>
    </li>
  );
}

function InlineAdd({
  label,
  placeholder,
  onAdd,
  variant = "lesson",
}: {
  label: string;
  placeholder: string;
  onAdd: (title: string) => Promise<void>;
  variant?: "lesson" | "module";
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const title = value.trim();
    if (!title || busy) return;
    setBusy(true);
    await onAdd(title);
    setBusy(false);
    setValue("");
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "flex w-full items-center gap-2 rounded-md text-sm font-medium transition-colors",
          variant === "module"
            ? "justify-center border border-dashed px-3 py-2.5 text-foreground-secondary hover:border-primary hover:text-primary"
            : "px-2 py-2 text-primary hover:bg-primary-light/60"
        )}
      >
        <Plus className="h-4 w-4" />
        {label}
      </button>
    );
  }

  return (
    <div className={cn("flex items-center gap-1.5", variant === "lesson" && "px-1 py-1")}>
      <input
        autoFocus
        value={value}
        disabled={busy}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") submit();
          if (event.key === "Escape") {
            setValue("");
            setOpen(false);
          }
        }}
        onBlur={() => {
          if (!value.trim()) setOpen(false);
        }}
        placeholder={`${placeholder} — press Enter`}
        aria-label={label}
        className="h-8 min-w-0 flex-1 rounded-md border border-primary bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
      />
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={submit}
        disabled={busy || !value.trim()}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-white disabled:opacity-50"
        aria-label={label}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------

function LessonEditor({
  lesson,
  modules,
  saveState,
  onPatch,
  onMove,
  onDelete,
}: {
  lesson: Lesson;
  modules: CourseModule[];
  saveState: SaveState;
  onPatch: (patch: LessonPatch) => void;
  onMove: (moduleId: string | null) => void;
  onDelete: () => void;
}) {
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [videoDraft, setVideoDraft] = useState(lesson.videoUrl ?? "");
  const words = countWords(lesson.content);
  const suggestedMinutes = Math.max(1, Math.ceil(words / 200));
  const videoInvalid = videoDraft.trim() !== "" && !isValidUrl(videoDraft.trim());

  function changeVideo(value: string) {
    setVideoDraft(value);
    const trimmed = value.trim();
    if (!trimmed) onPatch({ videoUrl: null });
    else if (isValidUrl(trimmed)) onPatch({ videoUrl: trimmed });
  }

  return (
    <div className="rounded-xl border bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <div className="inline-flex rounded-lg bg-background-secondary p-0.5" role="tablist" aria-label="Lesson view">
          {([
            { id: "edit", label: "Write", icon: Pencil },
            { id: "preview", label: "Learner preview", icon: Eye },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              onClick={() => setMode(tab.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                mode === tab.id ? "bg-white text-foreground shadow-sm" : "text-foreground-secondary hover:text-foreground"
              )}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <SaveIndicator state={saveState} />
          <Button variant="ghost" size="sm" onClick={onDelete} className="text-error hover:bg-error/10 hover:text-error">
            <Trash2 className="h-4 w-4 mr-1" />
            Delete
          </Button>
        </div>
      </div>

      {mode === "edit" ? (
        <div className="space-y-5 p-5">
          <div>
            <input
              value={lesson.title}
              onChange={(event) => onPatch({ title: event.target.value })}
              placeholder="Lesson title"
              aria-label="Lesson title"
              className="w-full border-0 border-b border-transparent bg-transparent pb-1 text-2xl font-bold placeholder:text-foreground-tertiary hover:border-border focus:border-primary focus:outline-none"
            />
            {!lesson.title.trim() && (
              <p className="mt-1 text-xs text-error">A lesson needs a title.</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_auto]">
            <div className="space-y-1.5">
              <label htmlFor="lesson-module" className="text-xs font-medium text-foreground-secondary">Module</label>
              <Select
                id="lesson-module"
                value={lesson.moduleId ?? ""}
                onChange={(event) => onMove(event.target.value || null)}
              >
                <option value="">No module (standalone)</option>
                {modules.map((module) => (
                  <option key={module.id} value={module.id}>{module.title}</option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lesson-video" className="text-xs font-medium text-foreground-secondary">
                Video link <span className="font-normal text-foreground-tertiary">(optional)</span>
              </label>
              <Input
                id="lesson-video"
                value={videoDraft}
                onChange={(event) => changeVideo(event.target.value)}
                placeholder="YouTube, Vimeo, Loom or .mp4 link"
                error={videoInvalid}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lesson-minutes" className="text-xs font-medium text-foreground-secondary">Minutes</label>
              <Input
                id="lesson-minutes"
                type="number"
                min={1}
                value={lesson.estimatedMinutes || ""}
                onChange={(event) => onPatch({ estimatedMinutes: Number(event.target.value) })}
                className="w-24"
              />
            </div>
          </div>

          {videoInvalid && (
            <p className="-mt-3 text-xs text-error">
              That doesn&apos;t look like a full link. Paste the address starting with https://
            </p>
          )}
          {lesson.videoUrl && !videoInvalid && <VideoPreview url={lesson.videoUrl} />}

          <RichTextEditor
            initialValue={lesson.content}
            onChange={(html) => onPatch({ content: html })}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground-tertiary">
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {words} {words === 1 ? "word" : "words"} · about {suggestedMinutes} min to read
            </span>
            {words > 0 && suggestedMinutes !== lesson.estimatedMinutes && !lesson.videoUrl && (
              <button
                type="button"
                onClick={() => onPatch({ estimatedMinutes: suggestedMinutes })}
                className="font-medium text-primary hover:underline"
              >
                Set lesson to {suggestedMinutes} min
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-background p-5">
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-xl font-bold">{lesson.title || "Untitled lesson"}</h2>
              <span className="flex shrink-0 items-center gap-1.5 text-sm text-foreground-secondary">
                <Clock className="h-4 w-4" />
                {lesson.estimatedMinutes} min
              </span>
            </div>
            {lesson.videoUrl && <VideoPreview url={lesson.videoUrl} />}
            <div className="rounded-lg border bg-white p-6">
              {words > 0 ? (
                <div className="lesson-content" dangerouslySetInnerHTML={{ __html: lesson.content }} />
              ) : (
                <p className="text-sm text-foreground-tertiary">
                  Nothing written yet. Switch to Write to add the lesson content.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "idle") return null;
  return (
    <span
      role="status"
      className={cn(
        "flex items-center gap-1.5 text-xs font-medium",
        state === "error" ? "text-error" : "text-foreground-secondary"
      )}
    >
      {state === "saving" && <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…</>}
      {state === "saved" && <><Check className="h-3.5 w-3.5 text-success-hover" /> All changes saved</>}
      {state === "error" && <><AlertCircle className="h-3.5 w-3.5" /> Couldn&apos;t save. Keep typing to retry.</>}
    </span>
  );
}
