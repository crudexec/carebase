"use client";

import { ICD10Search } from "@/components/care-plan/icd10-search";
import { Label } from "@/components/ui";
import type { CareNeedsData } from "./unified-client-form/types";

export function ClientPrimaryDiagnosisField({ data, onChange }: {
  data: CareNeedsData;
  onChange: (diagnosis: CareNeedsData) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor="primaryDiagnosis">Primary Diagnosis</Label>
      <ICD10Search
        id="primaryDiagnosis"
        value={data.primaryDiagnosis}
        placeholder="Search by ICD-10 code or condition"
        matchExactCode
        onTextChange={text => onChange({ primaryDiagnosis: text, primaryDiagnosisDescription: "" })}
        onSelect={(code, description) => onChange({ primaryDiagnosis: code, primaryDiagnosisDescription: description })}
      />
      <p aria-live="polite" className="text-sm text-foreground-secondary">{data.primaryDiagnosisDescription}</p>
    </div>
  );
}
