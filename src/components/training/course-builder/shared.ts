import type { TrainingCategory, UserRole } from "@prisma/client";

export type Lesson = {
  id: string;
  title: string;
  content: string;
  moduleId: string | null;
  videoUrl: string | null;
  estimatedMinutes: number;
  orderIndex: number;
};

export type CourseModule = {
  id: string;
  title: string;
  description: string | null;
  orderIndex: number;
  isRequired: boolean;
  lessons: Lesson[];
};

export type Course = {
  id: string;
  title: string;
  description: string | null;
  category: TrainingCategory;
  durationMinutes: number;
  ceuCredits: number;
  contactHours: number;
  learningObjectives: string[];
  requiresAssessment: boolean;
  passingScore: number | null;
  isRecurring: boolean;
  recurrenceMonths: number | null;
  requiredForRoles: UserRole[];
  requiredForNewHires: boolean;
  newHireDueDays: number | null;
  isActive: boolean;
};

export type QuizQuestionType = "MULTIPLE_CHOICE" | "TRUE_FALSE" | "MULTIPLE_SELECT";

export type QuizQuestion = {
  /** Client-only key so cards keep their identity while being reordered. */
  key: string;
  question: string;
  type: QuizQuestionType;
  options: { id: string; text: string }[];
  correctIds: string[];
  explanation: string;
  points: number;
};

export type QuizState = {
  exists: boolean;
  title: string;
  description: string;
  passingScore: number;
  maxAttempts: string;
  timeLimit: string;
  questions: QuizQuestion[];
};

export const CATEGORY_OPTIONS: { value: TrainingCategory; label: string }[] = [
  { value: "ORIENTATION", label: "Orientation" },
  { value: "CLINICAL_SKILLS", label: "Clinical Skills" },
  { value: "SAFETY", label: "Safety" },
  { value: "COMPLIANCE", label: "Compliance" },
  { value: "INFECTION_CONTROL", label: "Infection Control" },
  { value: "PATIENT_RIGHTS", label: "Patient Rights" },
  { value: "DOCUMENTATION", label: "Documentation" },
  { value: "EMERGENCY_PROCEDURES", label: "Emergency Procedures" },
  { value: "SPECIALTY_CARE", label: "Specialty Care" },
  { value: "PROFESSIONAL_DEVELOPMENT", label: "Professional Development" },
  { value: "LEADERSHIP", label: "Leadership" },
  { value: "TECHNOLOGY", label: "Technology" },
];

export const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "CARER", label: "Carer" },
  { value: "STAFF", label: "Staff" },
  { value: "SUPERVISOR", label: "Supervisor" },
  { value: "OPS_MANAGER", label: "Ops Manager" },
  { value: "CLINICAL_DIRECTOR", label: "Clinical Director" },
  { value: "ADMIN", label: "Admin" },
];

export function makeId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2);
}

export function htmlToText(html: string) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function countWords(html: string) {
  const text = htmlToText(html);
  return text ? text.split(" ").length : 0;
}

export function isValidUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Turns a YouTube / Vimeo / Loom share link into an embeddable player URL. */
export function getVideoEmbedUrl(value: string | null | undefined): string | null {
  if (!value || !isValidUrl(value)) return null;
  const url = new URL(value);
  const host = url.hostname.replace(/^www\./, "");

  if (host === "youtu.be") {
    const id = url.pathname.slice(1);
    return id ? `https://www.youtube.com/embed/${id}` : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com") {
    if (url.pathname.startsWith("/embed/")) return value;
    const id = url.searchParams.get("v") ?? url.pathname.match(/^\/shorts\/([^/]+)/)?.[1];
    return id ? `https://www.youtube.com/embed/${id}` : null;
  }
  if (host === "vimeo.com") {
    const id = url.pathname.match(/^\/(\d+)/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }
  if (host === "player.vimeo.com") return value;
  if (host === "loom.com") {
    const id = url.pathname.match(/^\/(?:share|embed)\/([^/]+)/)?.[1];
    return id ? `https://www.loom.com/embed/${id}` : null;
  }
  return null;
}

export function isDirectVideoFile(value: string | null | undefined) {
  return !!value && /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(value);
}

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}
