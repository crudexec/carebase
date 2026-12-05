// Types for the client creation form

export interface BasicInfoData {
  firstName: string;
  lastName: string;
  status: "PROSPECT" | "ONBOARDING" | "ACTIVE" | "INACTIVE";
  dateOfBirth: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
}

export interface CareNeedsData {
  primaryDiagnosis: string;
  primaryDiagnosisDescription: string;
}

export interface ReferralSourceData {
  referralSourceId: string;
  referralSourceOther: string;
  referralDate: string;
  reason: string;
}

export interface FullProfileData {
  // Emergency Contact
  emergencyContact: string;
  emergencyPhone: string;
  emergencyRelation: string;
  // Insurance
  medicaidId: string;
  medicaidPayerId: string;
  secondaryInsuranceId: string;
  secondaryPayerId: string;
  insuranceInfo: string;
  // PCP Information
  physicianName: string;
  physicianNpi: string;
  physicianPhone: string;
  physicianFax: string;
  physicianAddress: string;
  // Medical Notes
  medicalNotes: string;
  // Assigned Carer
  assignedCarerId: string;
}

export interface UnifiedFormData extends BasicInfoData, CareNeedsData, ReferralSourceData, FullProfileData {}

export interface StepProps {
  data: UnifiedFormData;
  onChange: (updates: Partial<UnifiedFormData>) => void;
  errors?: Record<string, string>;
}

export interface ReferralSource {
  id: string;
  name: string;
  type: string;
}

export interface CarerData {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  role?: string;
}

export const US_STATES = [
  { value: "MD", label: "Maryland" },
  { value: "DC", label: "District of Columbia" },
  { value: "VA", label: "Virginia" },
  { value: "PA", label: "Pennsylvania" },
  { value: "DE", label: "Delaware" },
  { value: "WV", label: "West Virginia" },
] as const;

export const CLIENT_STATUS_OPTIONS = [
  { value: "PROSPECT", label: "Prospect" },
  { value: "ONBOARDING", label: "Onboarding" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
] as const;

export const DEFAULT_FORM_DATA: UnifiedFormData = {
  // Basic Info
  firstName: "",
  lastName: "",
  status: "PROSPECT",
  dateOfBirth: "",
  phone: "",
  address: "",
  city: "",
  state: "MD",
  zipCode: "",
  // Care Needs
  primaryDiagnosis: "",
  primaryDiagnosisDescription: "",
  // Referral Source
  referralSourceId: "",
  referralSourceOther: "",
  referralDate: new Date().toISOString().split("T")[0],
  reason: "",
  // Full Profile
  emergencyContact: "",
  emergencyPhone: "",
  emergencyRelation: "",
  medicaidId: "",
  medicaidPayerId: "",
  secondaryInsuranceId: "",
  secondaryPayerId: "",
  insuranceInfo: "",
  physicianName: "",
  physicianNpi: "",
  physicianPhone: "",
  physicianFax: "",
  physicianAddress: "",
  medicalNotes: "",
  assignedCarerId: "",
};
