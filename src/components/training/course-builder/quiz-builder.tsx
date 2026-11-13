"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  FileQuestion,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button, Input, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";
import { makeId, type QuizQuestion, type QuizQuestionType, type QuizState } from "./shared";

const TYPE_OPTIONS: { value: QuizQuestionType; label: string; hint: string }[] = [
  { value: "MULTIPLE_CHOICE", label: "One answer", hint: "Click the circle next to the correct answer." },
  { value: "MULTIPLE_SELECT", label: "Several answers", hint: "Tick every answer that is correct." },
  { value: "TRUE_FALSE", label: "True / False", hint: "Pick whether the statement is true or false." },
];

function newQuestion(type: QuizQuestionType = "MULTIPLE_CHOICE"): QuizQuestion {
  if (type === "TRUE_FALSE") {
    const yes = makeId();
    return {
      key: makeId(),
      question: "",
      type,
      options: [{ id: yes, text: "True" }, { id: makeId(), text: "False" }],
      correctIds: [yes],
      explanation: "",
      points: 1,
    };
  }
  return {
    key: makeId(),
    question: "",
    type,
    options: [
      { id: makeId(), text: "" },
      { id: makeId(), text: "" },
      { id: makeId(), text: "" },
    ],
    correctIds: [],
    explanation: "",
    points: 1,
  };
}

function questionIssues(question: QuizQuestion) {
  const issues: string[] = [];
  if (!question.question.trim()) issues.push("Write the question");
  if (question.options.some((option) => !option.text.trim())) issues.push("Fill in or remove empty answers");
  if (question.correctIds.length === 0) issues.push("Mark the correct answer");
  return issues;
}

export function QuizBuilder({
  courseId,
  quiz,
  setQuiz,
  onSaved,
}: {
  courseId: string;
  quiz: QuizState;
  setQuiz: React.Dispatch<React.SetStateAction<QuizState>>;
  onSaved: (passingScore: number) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showIssues, setShowIssues] = useState(false);

  const { questions } = quiz;
  const totalPoints = questions.reduce((sum, question) => sum + question.points, 0);
  const issueCount = useMemo(
    () => questions.filter((question) => questionIssues(question).length > 0).length,
    [questions]
  );

  function update(patch: Partial<QuizState>) {
    setQuiz((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  }

  function updateQuestion(key: string, change: (question: QuizQuestion) => QuizQuestion) {
    update({ questions: questions.map((question) => (question.key === key ? change(question) : question)) });
  }

  function changeType(question: QuizQuestion, type: QuizQuestionType): QuizQuestion {
    if (type === question.type) return question;
    if (type === "TRUE_FALSE") {
      return { ...newQuestion("TRUE_FALSE"), key: question.key, question: question.question, explanation: question.explanation, points: question.points };
    }
    if (question.type === "TRUE_FALSE") {
      return { ...newQuestion(type), key: question.key, question: question.question, explanation: question.explanation, points: question.points };
    }
    return {
      ...question,
      type,
      correctIds: type === "MULTIPLE_CHOICE" ? question.correctIds.slice(0, 1) : question.correctIds,
    };
  }

  function toggleCorrect(question: QuizQuestion, optionId: string): QuizQuestion {
    if (question.type !== "MULTIPLE_SELECT") return { ...question, correctIds: [optionId] };
    return {
      ...question,
      correctIds: question.correctIds.includes(optionId)
        ? question.correctIds.filter((id) => id !== optionId)
        : [...question.correctIds, optionId],
    };
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[index], next[target]] = [next[target], next[index]];
    update({ questions: next });
  }

  function duplicate(index: number) {
    const source = questions[index];
    const idMap = new Map(source.options.map((option) => [option.id, makeId()]));
    const copy: QuizQuestion = {
      ...source,
      key: makeId(),
      options: source.options.map((option) => ({ ...option, id: idMap.get(option.id)! })),
      correctIds: source.correctIds.map((id) => idMap.get(id)!),
    };
    update({ questions: [...questions.slice(0, index + 1), copy, ...questions.slice(index + 1)] });
  }

  async function save() {
    if (questions.length === 0) {
      toast.error("Add at least one question before saving the quiz");
      return;
    }
    if (issueCount > 0) {
      setShowIssues(true);
      toast.error(`${issueCount} ${issueCount === 1 ? "question needs" : "questions need"} attention`);
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/training/courses/${courseId}/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: quiz.title.trim() || "Final Quiz",
          description: quiz.description.trim() || undefined,
          passingScore: quiz.passingScore,
          maxAttempts: quiz.maxAttempts ? Number(quiz.maxAttempts) : null,
          timeLimit: quiz.timeLimit ? Number(quiz.timeLimit) : null,
          questions: questions.map((question) => ({
            question: question.question.trim(),
            type: question.type,
            options: question.options.map((option) => ({ id: option.id, text: option.text.trim() })),
            correctIds: question.correctIds,
            explanation: question.explanation.trim() || undefined,
            points: question.points,
          })),
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to save quiz");
      }
      setQuiz((prev) => ({ ...prev, exists: true }));
      setDirty(false);
      setShowIssues(false);
      onSaved(quiz.passingScore);
      toast.success("Quiz saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save quiz");
    } finally {
      setSaving(false);
    }
  }

  if (questions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-white px-6 py-16 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-light">
          <FileQuestion className="h-6 w-6 text-primary" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Check understanding with a quiz</h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-foreground-secondary">
          Staff must pass the quiz to complete the course and receive their certificate.
          A quiz is optional; without one, finishing every lesson completes the course.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {TYPE_OPTIONS.map((type) => (
            <Button key={type.value} variant="secondary" onClick={() => update({ questions: [newQuestion(type.value)] })}>
              <Plus className="h-4 w-4 mr-1.5" />
              {type.label} question
            </Button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
      <div className="space-y-4">
        {questions.map((question, index) => {
          const issues = questionIssues(question);
          const typeInfo = TYPE_OPTIONS.find((type) => type.value === question.type)!;
          return (
            <div
              key={question.key}
              className={cn(
                "rounded-xl border bg-white",
                showIssues && issues.length > 0 && "border-warning"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">
                    {index + 1}
                  </span>
                  <div className="inline-flex rounded-lg bg-background-secondary p-0.5">
                    {TYPE_OPTIONS.map((type) => (
                      <button
                        key={type.value}
                        type="button"
                        aria-pressed={question.type === type.value}
                        onClick={() => updateQuestion(question.key, (current) => changeType(current, type.value))}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                          question.type === type.value
                            ? "bg-white text-foreground shadow-sm"
                            : "text-foreground-secondary hover:text-foreground"
                        )}
                      >
                        {type.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 text-foreground-tertiary">
                  <IconButton label="Move question up" disabled={index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Move question down" disabled={index === questions.length - 1} onClick={() => move(index, 1)}>
                    <ArrowDown className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Duplicate question" onClick={() => duplicate(index)}>
                    <Copy className="h-4 w-4" />
                  </IconButton>
                  <IconButton
                    label="Delete question"
                    danger
                    onClick={() => update({ questions: questions.filter((item) => item.key !== question.key) })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>

              <div className="space-y-4 p-4">
                <Textarea
                  value={question.question}
                  onChange={(event) => updateQuestion(question.key, (current) => ({ ...current, question: event.target.value }))}
                  placeholder={question.type === "TRUE_FALSE" ? "Write a statement that is true or false" : "Write your question"}
                  aria-label={`Question ${index + 1}`}
                  rows={2}
                  className="text-base font-medium"
                />

                <div className="space-y-2">
                  <p className="text-xs text-foreground-secondary">{typeInfo.hint}</p>
                  {question.options.map((option, optionIndex) => {
                    const correct = question.correctIds.includes(option.id);
                    return (
                      <div
                        key={option.id}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors",
                          correct ? "border-success bg-success-light/50" : "border-border"
                        )}
                      >
                        <button
                          type="button"
                          role={question.type === "MULTIPLE_SELECT" ? "checkbox" : "radio"}
                          aria-checked={correct}
                          aria-label={`Mark answer ${optionIndex + 1} as correct`}
                          onClick={() => updateQuestion(question.key, (current) => toggleCorrect(current, option.id))}
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center border-2 transition-colors",
                            question.type === "MULTIPLE_SELECT" ? "rounded-md" : "rounded-full",
                            correct
                              ? "border-success-hover bg-success-hover text-white"
                              : "border-border bg-white text-transparent hover:border-success-hover"
                          )}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </button>
                        {question.type === "TRUE_FALSE" ? (
                          <span className="flex-1 px-1 py-1 text-sm font-medium">{option.text}</span>
                        ) : (
                          <input
                            value={option.text}
                            onChange={(event) => updateQuestion(question.key, (current) => ({
                              ...current,
                              options: current.options.map((item) => (
                                item.id === option.id ? { ...item, text: event.target.value } : item
                              )),
                            }))}
                            onKeyDown={(event) => {
                              // Enter on the last answer adds another, for fast entry.
                              if (event.key === "Enter" && optionIndex === question.options.length - 1 && option.text.trim()) {
                                event.preventDefault();
                                updateQuestion(question.key, (current) => ({
                                  ...current,
                                  options: [...current.options, { id: makeId(), text: "" }],
                                }));
                              }
                            }}
                            autoFocus={optionIndex > 2 && optionIndex === question.options.length - 1 && !option.text}
                            placeholder={`Answer ${optionIndex + 1}`}
                            aria-label={`Answer ${optionIndex + 1}`}
                            className="h-8 min-w-0 flex-1 bg-transparent px-1 text-sm focus:outline-none"
                          />
                        )}
                        {correct && (
                          <span className="shrink-0 text-xs font-medium text-success-hover">Correct</span>
                        )}
                        {question.type !== "TRUE_FALSE" && question.options.length > 2 && (
                          <button
                            type="button"
                            aria-label={`Remove answer ${optionIndex + 1}`}
                            onClick={() => updateQuestion(question.key, (current) => ({
                              ...current,
                              options: current.options.filter((item) => item.id !== option.id),
                              correctIds: current.correctIds.filter((id) => id !== option.id),
                            }))}
                            className="shrink-0 rounded p-1 text-foreground-tertiary hover:bg-error/10 hover:text-error"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {question.type !== "TRUE_FALSE" && (
                    <button
                      type="button"
                      onClick={() => updateQuestion(question.key, (current) => ({
                        ...current,
                        options: [...current.options, { id: makeId(), text: "" }],
                      }))}
                      className="flex items-center gap-1.5 px-2 py-1 text-sm font-medium text-primary hover:underline"
                    >
                      <Plus className="h-4 w-4" />
                      Add answer
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
                  <div className="space-y-1.5">
                    <label htmlFor={`explanation-${question.key}`} className="text-xs font-medium text-foreground-secondary">
                      Explanation <span className="font-normal text-foreground-tertiary">(shown after the quiz)</span>
                    </label>
                    <Input
                      id={`explanation-${question.key}`}
                      value={question.explanation}
                      onChange={(event) => updateQuestion(question.key, (current) => ({ ...current, explanation: event.target.value }))}
                      placeholder="Why is this the right answer?"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor={`points-${question.key}`} className="text-xs font-medium text-foreground-secondary">Points</label>
                    <Input
                      id={`points-${question.key}`}
                      type="number"
                      min={1}
                      value={question.points}
                      onChange={(event) => updateQuestion(question.key, (current) => ({
                        ...current,
                        points: Math.max(1, Math.round(Number(event.target.value)) || 1),
                      }))}
                      className="w-20"
                    />
                  </div>
                </div>

                {showIssues && issues.length > 0 && (
                  <p className="flex items-center gap-1.5 text-sm text-warning-hover">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {issues.join(" · ")}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed bg-white p-3">
          <span className="px-1 text-sm font-medium text-foreground-secondary">Add question:</span>
          {TYPE_OPTIONS.map((type) => (
            <Button
              key={type.value}
              variant="secondary"
              size="sm"
              onClick={() => update({ questions: [...questions, newQuestion(type.value)] })}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              {type.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Settings + save */}
      <aside className="space-y-4 rounded-xl border bg-white p-4 lg:sticky lg:top-4">
        <div className="space-y-1.5">
          <label htmlFor="quiz-title" className="text-xs font-medium text-foreground-secondary">Quiz title</label>
          <Input id="quiz-title" value={quiz.title} onChange={(event) => update({ title: event.target.value })} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="quiz-description" className="text-xs font-medium text-foreground-secondary">
            Instructions <span className="font-normal text-foreground-tertiary">(optional)</span>
          </label>
          <Textarea
            id="quiz-description"
            value={quiz.description}
            onChange={(event) => update({ description: event.target.value })}
            placeholder="Shown to staff before they start"
            rows={2}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="quiz-pass" className="text-xs font-medium text-foreground-secondary">Pass mark</label>
            <span className="text-sm font-semibold tabular-nums">{quiz.passingScore}%</span>
          </div>
          <input
            id="quiz-pass"
            type="range"
            min={50}
            max={100}
            step={5}
            value={quiz.passingScore}
            onChange={(event) => update({ passingScore: Number(event.target.value) })}
            className="w-full accent-primary"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="quiz-attempts" className="text-xs font-medium text-foreground-secondary">Attempts</label>
            <Input
              id="quiz-attempts"
              type="number"
              min={1}
              value={quiz.maxAttempts}
              onChange={(event) => update({ maxAttempts: event.target.value })}
              placeholder="Unlimited"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="quiz-time" className="text-xs font-medium text-foreground-secondary">Time limit (min)</label>
            <Input
              id="quiz-time"
              type="number"
              min={1}
              value={quiz.timeLimit}
              onChange={(event) => update({ timeLimit: event.target.value })}
              placeholder="None"
            />
          </div>
        </div>

        <div className="rounded-lg bg-background-secondary px-3 py-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-foreground-secondary">Questions</span>
            <span className="font-medium">{questions.length}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span className="text-foreground-secondary">Total points</span>
            <span className="font-medium">{totalPoints}</span>
          </div>
        </div>

        <Button className="w-full" onClick={save} disabled={saving || (!dirty && quiz.exists)}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          {quiz.exists ? "Save quiz" : "Create quiz"}
        </Button>
        <p role="status" className="flex items-center justify-center gap-1.5 text-xs text-foreground-secondary">
          {dirty ? (
            <>
              <span className="h-2 w-2 rounded-full bg-warning" />
              Unsaved changes
            </>
          ) : quiz.exists ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-success-hover" />
              Quiz is saved
            </>
          ) : null}
        </p>
      </aside>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded p-1.5 transition-colors disabled:opacity-30 disabled:pointer-events-none",
        danger ? "hover:bg-error/10 hover:text-error" : "hover:bg-background-secondary hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
