"use client";

import * as React from "react";
import { ClientPrimaryDiagnosisField } from "../../client-primary-diagnosis-field";
import { HeartPulse } from "lucide-react";
import { StepProps } from "../types";

export function CareNeedsStep({ data, onChange }: StepProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 pb-4 border-b border-border">
        <div className="p-2 rounded-lg bg-primary/10 text-primary">
          <HeartPulse className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">Care Needs</h2>
        </div>
      </div>

      <ClientPrimaryDiagnosisField data={data} onChange={onChange} />
    </div>
  );
}
