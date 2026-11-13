"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileQuestion,
  Layers,
  Loader2,
  Settings,
} from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb, Button } from "@/components/ui";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ContentBuilder } from "@/components/training/course-builder/content-builder";
import { QuizBuilder } from "@/components/training/course-builder/quiz-builder";
import { SettingsPanel } from "@/components/training/course-builder/settings-panel";
import {
  countWords,
  formatMinutes,
  makeId,
  type Course,
  type CourseModule,
  type Lesson,
  type QuizQuestion,
  type QuizState,
} from "@/components/training/course-builder/shared";

type Tab = "content" | "quiz" | "settings";

const EMPTY_QUIZ: QuizState = {
  exists: false,
  title: "Final Quiz",
  description: "",
  passingScore: 80,
  maxAttempts: "",
  timeLimit: "",
  questions: [],
};

/** Lessons are stored with a placeholder paragraph when empty; show them as blank. */
function normalizeLesson(lesson: Lesson): Lesson {
  return countWords(lesson.content) === 0 ? { ...lesson, content: "" } : lesson;
}

export default function EditTrainingCoursePage() {
  const params = useParams();
  const courseId = params.id as string;

  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [looseLessons, setLooseLessons] = useState<Lesson[]>([]);
  const [quiz, setQuiz] = useState<QuizState>(EMPTY_QUIZ);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("content");
  const [togglingActive, setTogglingActive] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [courseRes, modulesRes, lessonsRes, quizRes] = await Promise.all([
        fetch(`/api/training/courses/${courseId}`),
        fetch(`/api/training/courses/${courseId}/modules`),
        fetch(`/api/training/courses/${courseId}/lessons`),
        fetch(`/api/training/courses/${courseId}/quiz`),
      ]);
      if (!courseRes.ok) throw new Error(courseRes.status === 404 ? "Course not found" : "Failed to load course");

      const courseData: Course = await courseRes.json();
      const moduleData: CourseModule[] = modulesRes.ok ? await modulesRes.json() : [];
      const lessonData: Lesson[] = lessonsRes.ok ? await lessonsRes.json() : [];
      const quizData = quizRes.ok ? await quizRes.json() : { quiz: null };

      setCourse(courseData);
      setModules(moduleData.map((module) => ({ ...module, lessons: module.lessons.map(normalizeLesson) })));
      setLooseLessons(lessonData.filter((lesson) => !lesson.moduleId).map(normalizeLesson));

      if (quizData.quiz) {
        setQuiz({
          exists: true,
          title: quizData.quiz.title,
          description: quizData.quiz.description ?? "",
          passingScore: quizData.quiz.passingScore,
          maxAttempts: quizData.quiz.maxAttempts?.toString() ?? "",
          timeLimit: quizData.quiz.timeLimit?.toString() ?? "",
          questions: quizData.quiz.questions.map((question: Omit<QuizQuestion, "key">) => ({
            key: makeId(),
            question: question.question,
            type: question.type,
            options: question.options,
            correctIds: question.correctIds ?? [],
            explanation: question.explanation ?? "",
            points: question.points,
          })),
        });
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Failed to load course");
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    load();
  }, [load]);

  const allLessons = useMemo(
    () => [...modules.flatMap((module) => module.lessons), ...looseLessons],
    [modules, looseLessons]
  );
  const lessonMinutes = allLessons.reduce((sum, lesson) => sum + lesson.estimatedMinutes, 0);
  const emptyLessons = allLessons.filter((lesson) => countWords(lesson.content) === 0 && !lesson.videoUrl).length;

  async function setActive(isActive: boolean) {
    if (!course) return;
    setTogglingActive(true);
    try {
      const response = await fetch(`/api/training/courses/${courseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      if (!response.ok) throw new Error();
      setCourse({ ...course, isActive });
      toast.success(isActive ? "Course is now available to staff" : "Course hidden from staff");
    } catch {
      toast.error("Failed to update course availability");
    } finally {
      setTogglingActive(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-foreground-tertiary" />
      </div>
    );
  }

  if (loadError || !course) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: "Training", href: "/training" }, { label: "Course" }]} />
        <div className="rounded-xl border bg-white py-12 text-center">
          <AlertCircle className="mx-auto mb-4 h-12 w-12 text-error" />
          <p className="text-foreground-secondary">{loadError || "Course not found"}</p>
          <Button asChild className="mt-4">
            <Link href="/training">Back to Training</Link>
          </Button>
        </div>
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: typeof Layers; detail: string; done: boolean }[] = [
    {
      id: "content",
      label: "Lessons",
      icon: Layers,
      detail: allLessons.length === 0
        ? "Nothing yet"
        : `${allLessons.length} ${allLessons.length === 1 ? "lesson" : "lessons"} · ${formatMinutes(lessonMinutes)}`,
      done: allLessons.length > 0 && emptyLessons === 0,
    },
    {
      id: "quiz",
      label: "Quiz",
      icon: FileQuestion,
      detail: quiz.exists
        ? `${quiz.questions.length} ${quiz.questions.length === 1 ? "question" : "questions"} · pass at ${quiz.passingScore}%`
        : "Optional",
      done: quiz.exists,
    },
    {
      id: "settings",
      label: "Settings",
      icon: Settings,
      detail: course.requiredForNewHires || course.requiredForRoles.length > 0 ? "Required training" : "Details and requirements",
      done: true,
    },
  ];

  const readiness = allLessons.length === 0
    ? "Add at least one lesson before staff can start this course."
    : emptyLessons > 0
      ? `${emptyLessons} ${emptyLessons === 1 ? "lesson has" : "lessons have"} no content yet.`
      : null;

  return (
    <div className="space-y-5">
      <Breadcrumb
        items={[
          { label: "Training", href: "/training" },
          { label: course.title, href: `/training/courses/${course.id}` },
          { label: "Course builder" },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{course.title}</h1>
          <p
            className={cn(
              "mt-1 flex items-center gap-1.5 text-sm",
              readiness ? "text-warning-hover" : "text-foreground-secondary"
            )}
          >
            {readiness ? (
              <><AlertCircle className="h-4 w-4 shrink-0" /> {readiness}</>
            ) : (
              <><CheckCircle2 className="h-4 w-4 shrink-0 text-success-hover" /> Ready for staff. Lesson edits save automatically.</>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="course-active" className="flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-1.5 text-sm font-medium">
            <Switch
              id="course-active"
              size="md"
              checked={course.isActive}
              disabled={togglingActive}
              onCheckedChange={setActive}
            />
            {course.isActive ? "Available to staff" : "Hidden from staff"}
          </label>
          <Button variant="secondary" asChild>
            <Link href={`/training/courses/${course.id}/learn`}>
              <Eye className="h-4 w-4 mr-2" />
              Preview as learner
            </Link>
          </Button>
          <Button asChild>
            <Link href={`/training/courses/${course.id}`}>Done</Link>
          </Button>
        </div>
      </div>

      <div role="tablist" aria-label="Course builder sections" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {tabs.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
              tab === item.id
                ? "border-primary bg-primary-light/60 ring-1 ring-primary"
                : "bg-white hover:border-primary/50"
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                tab === item.id ? "bg-primary text-white" : "bg-background-secondary text-foreground-secondary"
              )}
            >
              <item.icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{index + 1}. {item.label}</span>
              <span className="block truncate text-xs text-foreground-secondary">{item.detail}</span>
            </span>
            {item.done && item.id !== "settings" && (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-success-hover" aria-label="Complete" />
            )}
          </button>
        ))}
      </div>

      {/* Panels stay mounted so unsaved work survives switching tabs. */}
      <div role="tabpanel" className={cn(tab !== "content" && "hidden")}>
        <ContentBuilder
          courseId={courseId}
          modules={modules}
          setModules={setModules}
          looseLessons={looseLessons}
          setLooseLessons={setLooseLessons}
        />
      </div>
      <div role="tabpanel" className={cn(tab !== "quiz" && "hidden")}>
        <QuizBuilder
          courseId={courseId}
          quiz={quiz}
          setQuiz={setQuiz}
          onSaved={(passingScore) => setCourse((prev) => (
            prev ? { ...prev, requiresAssessment: true, passingScore } : prev
          ))}
        />
      </div>
      <div role="tabpanel" className={cn(tab !== "settings" && "hidden")}>
        <SettingsPanel
          course={course}
          lessonMinutes={lessonMinutes}
          onSaved={(updated) => setCourse((prev) => (prev ? { ...prev, ...updated, isActive: prev.isActive } : prev))}
        />
      </div>
    </div>
  );
}
