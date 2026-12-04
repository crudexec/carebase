"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Card, CardContent } from "@/components/ui";
import {
  ArrowLeft,
  ArrowRight,
  UserPlus,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { FormStepper } from "./form-stepper";
import { BasicInfoStep } from "./steps/basic-info-step";
import { CareNeedsStep } from "./steps/care-needs-step";
import { ReferralSourceStep } from "./steps/referral-source-step";
import { FullProfileStep } from "./steps/full-profile-step";
import {
  UnifiedFormData,
  DEFAULT_FORM_DATA,
  ReferralSource,
} from "./types";

const STEPS = [
  { id: 1, label: "Basic Info", description: "Personal details" },
  { id: 2, label: "Care Needs", description: "Primary diagnosis" },
  { id: 3, label: "Referral Source", description: "Where from" },
  { id: 4, label: "Full Profile", description: "Complete details" },
];

export function UnifiedClientForm() {
  const router = useRouter();

  // Form state
  const [formData, setFormData] = React.useState<UnifiedFormData>(DEFAULT_FORM_DATA);
  const [currentStep, setCurrentStep] = React.useState(1);
  const [completedSteps, setCompletedSteps] = React.useState<number[]>([]);
  const [expandedMode, setExpandedMode] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  // Loading states
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  // Reference data
  const [sources, setSources] = React.useState<ReferralSource[]>([]);
  const [isLoadingSources, setIsLoadingSources] = React.useState(true);

  React.useEffect(() => {
    fetchSources();
  }, []);

  const fetchSources = async () => {
    try {
      const response = await fetch("/api/referrals/sources");
      const data = await response.json();
      if (response.ok) {
        setSources(data.sources || []);
      }
    } catch (error) {
      console.error("Failed to fetch sources:", error);
    } finally {
      setIsLoadingSources(false);
    }
  };

  const handleChange = (updates: Partial<UnifiedFormData>) => {
    setFormData((prev) => ({ ...prev, ...updates }));
    // Clear errors for changed fields
    const updatedErrors = { ...errors };
    Object.keys(updates).forEach((key) => {
      delete updatedErrors[key];
    });
    setErrors(updatedErrors);
  };

  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {};

    if (step === 1) {
      if (!formData.firstName.trim()) {
        newErrors.firstName = "First name is required";
      }
      if (!formData.lastName.trim()) {
        newErrors.lastName = "Last name is required";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      if (!completedSteps.includes(currentStep)) {
        setCompletedSteps([...completedSteps, currentStep]);
      }

      const maxStep = expandedMode ? 4 : 3;
      if (currentStep < maxStep) {
        setCurrentStep(currentStep + 1);
      }
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleStepClick = (step: number) => {
    if (step <= Math.max(...completedSteps, currentStep)) {
      setCurrentStep(step);
    }
  };

  const handleToggleExpand = () => {
    setExpandedMode(!expandedMode);
    if (expandedMode && currentStep === 4) setCurrentStep(3);
    if (!expandedMode && currentStep === 3 && completedSteps.includes(3)) {
      setCurrentStep(4);
    }
  };

  const handleSubmit = async () => {
    // Validate current step before submitting
    if (!validateStep(currentStep)) return;

    // Mark current step as completed
    if (!completedSteps.includes(currentStep)) {
      setCompletedSteps([...completedSteps, currentStep]);
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload = {
        mode: "client",
        data: {
          ...formData,
          dateOfBirth: formData.dateOfBirth || undefined,
        },
      };

      const response = await fetch("/api/clients/unified", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to save");
      }

      toast.success("Client created successfully");
      router.push(`/clients/${result.id}`);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to save";
      setSubmitError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLastStep = currentStep === (expandedMode ? 4 : 3);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.back()}
            className="gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <div className="h-6 w-px bg-border" />
          <div>
            <h1 className="text-xl font-semibold text-foreground">
              Add New Client
            </h1>
          </div>
        </div>
      </div>

      {/* Progress Stepper */}
      <Card>
        <CardContent className="py-6">
          <FormStepper
            steps={STEPS}
            currentStep={currentStep}
            completedSteps={completedSteps}
            onStepClick={handleStepClick}
            expandedMode={expandedMode}
            onToggleExpand={handleToggleExpand}
          />
        </CardContent>
      </Card>

      {/* Error Alert */}
      {submitError && (
        <div className="p-4 rounded-lg bg-error/10 border border-error/20 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-error flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-error">Error saving</p>
            <p className="text-sm text-error/80 mt-1">{submitError}</p>
          </div>
          <button
            onClick={() => setSubmitError(null)}
            className="text-error/60 hover:text-error"
          >
            &times;
          </button>
        </div>
      )}

      {/* Form Content */}
      <Card>
        <CardContent className="py-6">
          {currentStep === 1 && (
            <BasicInfoStep
              data={formData}
              onChange={handleChange}
              errors={errors}
            />
          )}
          {currentStep === 2 && (
            <CareNeedsStep
              data={formData}
              onChange={handleChange}
              errors={errors}
            />
          )}
          {currentStep === 3 && (
            <ReferralSourceStep
              data={formData}
              onChange={handleChange}
              errors={errors}
              sources={sources}
              isLoadingSources={isLoadingSources}
            />
          )}
          {currentStep === 4 && expandedMode && (
            <FullProfileStep
              data={formData}
              onChange={handleChange}
              errors={errors}
            />
          )}
        </CardContent>
      </Card>

      {/* Navigation & Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Back Button */}
        <div>
          {currentStep > 1 && (
            <Button variant="secondary" onClick={handleBack}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {!isLastStep ? (
            <Button onClick={handleNext}>
              Continue
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          ) : (
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4 mr-2" />
              )}
              Save as Client
            </Button>
          )}
        </div>
      </div>

      {/* Helper Text */}
      {!expandedMode && currentStep === 3 && (
        <p className="text-center text-sm text-foreground-secondary">
          Need to add insurance, physician, or emergency contact details?{" "}
          <button
            type="button"
            onClick={handleToggleExpand}
            className="text-primary hover:underline"
          >
            Add Full Profile
          </button>
        </p>
      )}
    </div>
  );
}

export default UnifiedClientForm;
