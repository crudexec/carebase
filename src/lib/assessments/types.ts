import { AssessmentSectionType, AssessmentResponseType, ScoringMethod, QAStatus } from "@prisma/client";

// ============================================
// Response Configuration Types
// ============================================

export interface ScaleResponseConfig {
  minValue: number;
  maxValue: number;
  labels?: Record<number, string>; // e.g., { 0: "Independent", 3: "Dependent" }
}

export interface ChoiceOption {
  value: string;
  label: string;
  score?: number; // Score assigned when this option is selected
}

export interface ChoiceResponseConfig {
  options: ChoiceOption[];
}

export interface NumberResponseConfig {
  minValue?: number;
  maxValue?: number;
  unit?: string; // e.g., "lbs", "mmHg"
}

export interface TextResponseConfig {
  maxLength?: number;
  placeholder?: string;
}

// List field config - for simple lists of single values
export interface ListResponseConfig {
  itemType: "TEXT" | "NUMBER" | "DATE" | "TIME"; // Type of each item in the list
  itemLabel?: string; // Label for each item (e.g., "Medication", "Responsibility")
  minItems?: number;
  maxItems?: number;
  placeholder?: string;
}

// Repeater sub-field definition
export interface RepeaterSubField {
  id: string;
  label: string;
  type: "TEXT" | "NUMBER" | "DATE" | "TIME" | "SINGLE_CHOICE" | "YES_NO";
  required?: boolean;
  placeholder?: string;
  options?: string[]; // For SINGLE_CHOICE type
  width?: "full" | "half" | "third"; // Layout width
}

// Repeater field config - for complex multi-field items
export interface RepeaterResponseConfig {
  itemLabel?: string; // Label for each item group (e.g., "Medication", "Contact")
  addButtonLabel?: string; // Label for add button (e.g., "Add Medication")
  minItems?: number;
  maxItems?: number;
  subFields: RepeaterSubField[];
}

export type ResponseConfig =
  | ScaleResponseConfig
  | ChoiceResponseConfig
  | NumberResponseConfig
  | TextResponseConfig
  | ListResponseConfig
  | RepeaterResponseConfig
  | null;

// ============================================
// Scoring Configuration Types
// ============================================

export interface ScoringThresholds {
  low?: number;
  medium?: number;
  high?: number;
  skilled?: number;
}

export interface ScoringConfig {
  method: ScoringMethod;
  maxScore?: number;
  passingScore?: number;
  thresholds?: ScoringThresholds;
}

// ============================================
// Assessment Item Types
// ============================================

export interface AssessmentItemData {
  id: string;
  code: string;
  questionText: string;
  description?: string;
  responseType: AssessmentResponseType;
  required: boolean;
  order: number;
  responseOptions?: ChoiceOption[];
  minValue?: number;
  maxValue?: number;
  scoreMapping?: Record<string, number>; // Map response values to scores
  showIf?: ConditionalLogic;
  // Config for LIST type
  listConfig?: ListResponseConfig;
  // Config for REPEATER type
  repeaterConfig?: RepeaterResponseConfig;
}

export interface ConditionalLogic {
  itemCode: string;
  operator: "equals" | "not_equals" | "greater_than" | "less_than";
  value: string | number | boolean;
}

// ============================================
// Assessment Section Types
// ============================================

export interface AssessmentSectionData {
  id: string;
  sectionType: AssessmentSectionType;
  title: string;
  description?: string;
  instructions?: string;
  order: number;
  items: AssessmentItemData[];
  scoringConfig?: SectionScoringConfig;
}

export interface SectionScoringConfig {
  method?: ScoringMethod;
  maxScore?: number;
  weight?: number;
}

// ============================================
// Assessment Template Types
// ============================================

export type AssessmentTemplateStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export interface AssessmentTemplateData {
  id?: string;
  name: string;
  description?: string;
  status: AssessmentTemplateStatus;
  version: number;
  isRequired: boolean;
  scoringConfig: ScoringConfig;
  sections: AssessmentSectionData[];
}

// ============================================
// Assessment Template Schema Snapshot
// ============================================

export interface AssessmentTemplateSnapshot {
  templateId: string;
  templateName: string;
  description?: string;
  version: number;
  scoringConfig: ScoringConfig;
  sections: {
    id: string;
    sectionType: AssessmentSectionType;
    title: string;
    description?: string;
    instructions?: string;
    order: number;
    scoringConfig?: SectionScoringConfig;
    items: {
      id: string;
      code: string;
      questionText: string;
      description?: string;
      responseType: AssessmentResponseType;
      required: boolean;
      order: number;
      responseOptions?: unknown;
      minValue?: number;
      maxValue?: number;
      scoreMapping?: Record<string, number>;
      showIf?: ConditionalLogic;
      listConfig?: ListResponseConfig;
      repeaterConfig?: RepeaterResponseConfig;
    }[];
  }[];
}

// ============================================
// ICD-10 Diagnosis Value Type
// ============================================

export interface ICD10DiagnosisValue {
  code: string;
  description: string;
  type?: "PRIMARY" | "SECONDARY" | "ADMITTING" | "PRINCIPAL";
}

// ============================================
// Assessment Response Types
// ============================================

// List item value - simple single values
export type ListItemValue = string | number;

// Repeater item value - object with sub-field values
export type RepeaterItemValue = Record<string, string | number | boolean | null>;

export type ResponseValue =
  | string // TEXT
  | number // NUMBER, SCALE
  | boolean // YES_NO
  | string[] // MULTIPLE_CHOICE
  | Date // DATE
  | ICD10DiagnosisValue[] // ICD10_DIAGNOSIS
  | ListItemValue[] // LIST
  | RepeaterItemValue[] // REPEATER
  | null;

export interface AssessmentResponseData {
  itemId: string;
  value: ResponseValue;
  score?: number;
  notes?: string;
}

// Assessment data: { [itemId]: ResponseValue }
export type AssessmentData = Record<string, ResponseValue>;

// ============================================
// Assessment Instance Types
// ============================================

export type AssessmentStatus = "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type AssessmentType = "INITIAL" | "REASSESSMENT" | "DISCHARGE";

export interface AssessmentInstanceData {
  id: string;
  status: AssessmentStatus;
  assessmentType: AssessmentType;
  totalScore?: number;
  sectionScores?: Record<string, number>;
  careLevel?: "LOW" | "MEDIUM" | "HIGH" | "SKILLED";
  startedAt: string;
  completedAt?: string;
  notes?: string;
  qaStatus?: QAStatus;
  qaComment?: string;
}

// ============================================
// API Response Types
// ============================================

export interface AssessmentTemplateListItem {
  id: string;
  name: string;
  description?: string;
  version: number;
  isActive: boolean;
  isRequired: boolean;
  sectionsCount: number;
  itemsCount: number;
  scoringMethod: ScoringMethod;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentTemplateDetail extends AssessmentTemplateData {
  id: string;
  createdAt: string;
  updatedAt: string;
  stateConfigId?: string;
  companyId?: string;
}

export interface AssessmentListItem {
  id: string;
  templateName: string;
  templateVersion: number;
  status: AssessmentStatus;
  assessmentType: AssessmentType;
  totalScore?: number;
  careLevel?: string;
  startedAt: string;
  completedAt?: string;
  qaStatus?: QAStatus;
  client: {
    id: string;
    firstName: string;
    lastName: string;
  };
  assessor: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

export interface AssessmentDetail extends AssessmentInstanceData {
  template: {
    id: string;
    name: string;
    version: number;
  };
  client: {
    id: string;
    firstName: string;
    lastName: string;
  };
  assessor: {
    id: string;
    firstName: string;
    lastName: string;
  };
  responses: AssessmentResponseData[];
  qaReviewedAt?: string;
  qaReviewedBy?: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

// ============================================
// Response Type Metadata
// ============================================

export const RESPONSE_TYPE_LABELS: Record<AssessmentResponseType, string> = {
  TEXT_SHORT: "Short Text",
  TEXT_LONG: "Long Text",
  NUMBER: "Number",
  YES_NO: "Yes/No",
  SINGLE_CHOICE: "Single Choice",
  MULTIPLE_CHOICE: "Multiple Choice",
  DATE: "Date",
  TIME: "Time",
  DATETIME: "Date & Time",
  SIGNATURE: "Signature",
  PHOTO: "Photo",
  RATING_SCALE: "Rating Scale",
  BODY_MAP: "Body Map",
  MEDICATION_LIST: "Medication List",
  ICD10_DIAGNOSIS: "ICD-10 Diagnosis",
  LIST: "List",
  REPEATER: "Repeater",
  // Legacy types
  SCALE: "Scale",
  TEXT: "Free Text",
};

export const RESPONSE_TYPE_DESCRIPTIONS: Record<AssessmentResponseType, string> = {
  TEXT_SHORT: "Single line text input",
  TEXT_LONG: "Multi-line text area",
  NUMBER: "Numeric input with optional threshold alerts",
  YES_NO: "Simple yes or no toggle",
  SINGLE_CHOICE: "Select one option from a list",
  MULTIPLE_CHOICE: "Select multiple options from a list",
  DATE: "Date picker",
  TIME: "Time picker",
  DATETIME: "Combined date and time picker",
  SIGNATURE: "Digital signature capture",
  PHOTO: "Photo upload",
  RATING_SCALE: "Star or number rating",
  BODY_MAP: "Interactive body diagram for documenting pain and wounds",
  MEDICATION_LIST: "Search for medications and document their instructions",
  ICD10_DIAGNOSIS: "Search and select ICD-10 diagnosis codes",
  LIST: "Add multiple items of the same type (e.g., list of allergies)",
  REPEATER: "Add multiple items with sub-fields (e.g., medications with name, dose, frequency)",
  // Legacy types
  SCALE: "Numeric scale with defined min/max values (e.g., 0-3 for ADL scoring)",
  TEXT: "Free text response",
};

// Field types to show in the selector (excludes legacy types)
export const VISIBLE_RESPONSE_TYPES: AssessmentResponseType[] = [
  "TEXT_SHORT",
  "TEXT_LONG",
  "NUMBER",
  "YES_NO",
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "DATE",
  "TIME",
  "DATETIME",
  "SIGNATURE",
  "PHOTO",
  "RATING_SCALE",
  "BODY_MAP",
  "MEDICATION_LIST",
  "ICD10_DIAGNOSIS",
  "LIST",
  "REPEATER",
];

// ============================================
// Section Type Metadata
// ============================================

export const SECTION_TYPE_LABELS: Record<AssessmentSectionType, string> = {
  KATZ_ADL: "Katz ADL (Activities of Daily Living)",
  LAWTON_IADL: "Lawton IADL (Instrumental ADLs)",
  PHQ9: "PHQ-9 Depression Screening",
  MINI_COG: "Mini-Cog Dementia Screening",
  FALL_RISK: "Fall Risk Assessment",
  SKIN_INTEGRITY: "Skin Integrity Assessment",
  NUTRITION: "Nutritional Assessment",
  MEDICATION: "Medication Review",
  PAIN: "Pain Assessment",
  CUSTOM: "Custom Section",
  PT_HISTORY: "PT - Medical History",
  PT_FUNCTIONAL_STATUS: "PT - Functional Status",
  PT_MOBILITY: "PT - Mobility Assessment",
  PT_BALANCE: "PT - Balance Assessment",
  PT_TREATMENT_PLAN: "PT - Treatment Plan",
  OT_HISTORY: "OT - Medical History",
  OT_ADL_STATUS: "OT - ADL Status",
  OT_IADL_STATUS: "OT - IADL Status",
  OT_HOME_SAFETY: "OT - Home Safety Assessment",
  OT_TREATMENT_PLAN: "OT - Treatment Plan",
  ST_HISTORY: "ST - Medical History",
  ST_COGNITION: "ST - Cognition Assessment",
  ST_SPEECH: "ST - Speech Assessment",
  ST_SWALLOWING: "ST - Swallowing Assessment",
  ST_LANGUAGE: "ST - Language Assessment",
  ST_TREATMENT_PLAN: "ST - Treatment Plan",
  NURSING_VITALS: "Nursing - Vital Signs",
  NURSING_CARDIOPULMONARY: "Nursing - Cardiopulmonary",
  NURSING_NEUROLOGICAL: "Nursing - Neurological",
  NURSING_SKIN: "Nursing - Skin Assessment",
  NURSING_ELIMINATION: "Nursing - Elimination",
  NURSING_TREATMENT_PLAN: "Nursing - Treatment Plan",
};

export const SECTION_TYPE_CATEGORIES: Record<string, AssessmentSectionType[]> = {
  "Core Assessments": [
    "KATZ_ADL",
    "LAWTON_IADL",
    "PHQ9",
    "MINI_COG",
    "FALL_RISK",
    "SKIN_INTEGRITY",
    "NUTRITION",
    "MEDICATION",
    "PAIN",
  ],
  "Physical Therapy": [
    "PT_HISTORY",
    "PT_FUNCTIONAL_STATUS",
    "PT_MOBILITY",
    "PT_BALANCE",
    "PT_TREATMENT_PLAN",
  ],
  "Occupational Therapy": [
    "OT_HISTORY",
    "OT_ADL_STATUS",
    "OT_IADL_STATUS",
    "OT_HOME_SAFETY",
    "OT_TREATMENT_PLAN",
  ],
  "Speech Therapy": [
    "ST_HISTORY",
    "ST_COGNITION",
    "ST_SPEECH",
    "ST_SWALLOWING",
    "ST_LANGUAGE",
    "ST_TREATMENT_PLAN",
  ],
  Nursing: [
    "NURSING_VITALS",
    "NURSING_CARDIOPULMONARY",
    "NURSING_NEUROLOGICAL",
    "NURSING_SKIN",
    "NURSING_ELIMINATION",
    "NURSING_TREATMENT_PLAN",
  ],
  Custom: ["CUSTOM"],
};

// ============================================
// Scoring Method Metadata
// ============================================

export const SCORING_METHOD_LABELS: Record<ScoringMethod, string> = {
  SUM: "Sum",
  AVERAGE: "Average",
  WEIGHTED_SUM: "Weighted Sum",
  THRESHOLD: "Pass/Fail Threshold",
  CUSTOM: "Custom Scoring",
};

export const SCORING_METHOD_DESCRIPTIONS: Record<ScoringMethod, string> = {
  SUM: "Add up all item scores to get total score",
  AVERAGE: "Calculate the average of all item scores",
  WEIGHTED_SUM: "Sum of scores multiplied by section weights",
  THRESHOLD: "Pass or fail based on meeting a threshold score",
  CUSTOM: "Custom scoring logic defined per assessment",
};

// ============================================
// Helper Functions
// ============================================

export function responseTypeRequiresConfig(type: AssessmentResponseType): boolean {
  return ["SCALE", "RATING_SCALE", "SINGLE_CHOICE", "MULTIPLE_CHOICE", "LIST", "REPEATER"].includes(type);
}

export function getDefaultResponseConfig(type: AssessmentResponseType): ResponseConfig {
  switch (type) {
    case "SCALE":
    case "RATING_SCALE":
      return { minValue: 0, maxValue: 5 };
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE":
      return {
        options: [
          { value: "option1", label: "Option 1", score: 0 },
          { value: "option2", label: "Option 2", score: 1 },
        ],
      };
    case "NUMBER":
      return { minValue: 0, maxValue: 100 };
    case "TEXT":
    case "TEXT_LONG":
      return { maxLength: 2000 };
    case "TEXT_SHORT":
      return { maxLength: 100 };
    case "LIST":
      return {
        itemType: "TEXT",
        itemLabel: "Item",
        minItems: 0,
        maxItems: 20,
      };
    case "REPEATER":
      return {
        itemLabel: "Item",
        addButtonLabel: "Add Item",
        minItems: 0,
        maxItems: 20,
        subFields: [
          { id: "field1", label: "Field 1", type: "TEXT", required: true, width: "full" },
        ],
      };
    default:
      return null;
  }
}

export function generateItemCode(sectionType: AssessmentSectionType, index: number): string {
  const prefix = sectionType.replace(/_/g, "");
  return `${prefix}_Q${index + 1}`;
}
