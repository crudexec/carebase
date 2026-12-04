"use client";

import { isSkilledNursingAssessment } from "@/lib/care-plans/assessment-sources";
import * as React from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  Button,
  Badge,
  Breadcrumb,
  Checkbox,
  ConfirmActionModal,
} from "@/components/ui";
import {
  ArrowRight,
  Loader2,
  User,
  ClipboardList,
  FileText,
  Heart,
  CheckCircle,
  AlertCircle,
  Plus,
  ExternalLink,
  ArrowLeft,
  Trash2,
} from "lucide-react";

interface IntakeData {
  id: string;
  status: string;
  currentStep: number;
  totalSteps: number;
  notes: string | null;
  client: {
    id: string;
    firstName: string;
    lastName: string;
    dateOfBirth: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    zipCode: string | null;
    emergencyContact: string | null;
    emergencyPhone: string | null;
    emergencyRelation: string | null;
    medicaidId: string | null;
    insuranceInfo: string | null;
  };
  coordinator: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
  assessments: {
    id: string;
    startedAt: string;
    status: string;
    totalScore: number | null;
    interpretation: string | null;
    template: {
      id: string;
      name: string;
      version: number;
      companyId: string | null;
      stateConfigId: string | null;
      maxScore: number | null;
    };
  }[];
  consents: {
    id: string;
    status: string;
    template: {
      id: string;
      name: string;
      formType: string;
    };
    signatures: {
      id: string;
      signedAt: string | null;
    }[];
  }[];
  carePlans: {
    id: string;
    status: string;
    taskTemplates: {
      id: string;
      category: string;
      taskName: string;
      frequency: string;
    }[];
  }[];
}

interface AvailableTemplate {
  id: string;
  name: string;
  description: string | null;
  isRequired: boolean;
  isActive: boolean;
  sections: {
    id: string;
    items: { id: string }[];
  }[];
}

interface ConsentFormOption {
  id: string;
  name: string;
  description: string | null;
  isPublic: boolean;
}

interface IntakeConsentForm {
  id: string;
  template: ConsentFormOption;
  submission: { id: string; submittedAt: string } | null;
}

const WIZARD_STEPS = [
  { id: 1, name: "Client Info", icon: User },
  { id: 2, name: "Assessments", icon: ClipboardList },
  { id: 3, name: "Consents", icon: FileText },
  { id: 4, name: "Care Plan", icon: Heart },
  { id: 5, name: "Review", icon: CheckCircle },
];

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  SCHEDULED: { label: "Scheduled", color: "bg-primary/10 text-primary" },
  IN_PROGRESS: { label: "In Progress", color: "bg-warning/10 text-warning" },
  PENDING_APPROVAL: { label: "Pending Approval", color: "bg-secondary/10 text-secondary" },
  APPROVED: { label: "Approved", color: "bg-success/10 text-success" },
  REJECTED: { label: "Rejected", color: "bg-error/10 text-error" },
  CANCELLED: { label: "Cancelled", color: "bg-foreground/10 text-foreground-secondary" },
};

export default function IntakeWizardPage() {
  const router = useRouter();
  const params = useParams();
  const intakeId = params.id as string;

  const [intake, setIntake] = React.useState<IntakeData | null>(null);
  const [availableTemplates, setAvailableTemplates] = React.useState<AvailableTemplate[]>([]);
  const [consentForms, setConsentForms] = React.useState<IntakeConsentForm[]>([]);
  const [availableConsentForms, setAvailableConsentForms] = React.useState<ConsentFormOption[]>([]);
  const [savingFormId, setSavingFormId] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [currentStep, setCurrentStep] = React.useState(1);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [sourceId, setSourceId] = React.useState("");
  const [isGeneratingCarePlan, setIsGeneratingCarePlan] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [showDeleteModal, setShowDeleteModal] = React.useState(false);

  React.useEffect(() => {
    fetchIntake();
  }, [intakeId]);

  const fetchIntake = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/intake/${intakeId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch intake");
      }

      setIntake(data.intake);
      const preferredSource = (data.intake.assessments as IntakeData["assessments"]).find(
        a => a.status === "COMPLETED" && (isSkilledNursingAssessment(a.template) || a.template.id === "carebase-care-planning-v1")
      );
      setSourceId(preferredSource?.id ?? "");
      setAvailableTemplates(data.availableTemplates || []);
      setConsentForms(data.consentForms || []);
      setAvailableConsentForms(data.availableConsentForms || []);
      // Parse currentStep - handle both numeric strings and default to 1
      const step = parseInt(data.intake.currentStep, 10);
      setCurrentStep(isNaN(step) ? 1 : step);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch intake");
    } finally {
      setIsLoading(false);
    }
  };

  const updateStep = async (step: number) => {
    try {
      await fetch(`/api/intake/${intakeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentStep: step }),
      });
      setCurrentStep(step);
    } catch (err) {
      console.error("Failed to update step:", err);
    }
  };

  const handleNext = () => {
    if (currentStep < 5) {
      updateStep(currentStep + 1);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      updateStep(currentStep - 1);
    }
  };

  const startAssessment = async (templateId: string) => {
    try {
      const response = await fetch("/api/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          clientId: intake?.client.id,
          intakeId,
          assessmentType: "INITIAL",
        }),
      });

      const data = await response.json();

      if (response.ok) {
        toast.success("Assessment started");
        router.push(`/assessments/${data.assessment.id}`);
      }
    } catch (err) {
      console.error("Failed to start assessment:", err);
      toast.error("Failed to start assessment");
    }
  };

  const toggleConsentForm = async (template: ConsentFormOption, selected: boolean) => {
    const currentIds = consentForms.map((form) => form.template.id);
    const templateIds = selected
      ? [...currentIds, template.id]
      : currentIds.filter((templateId) => templateId !== template.id);

    setSavingFormId(template.id);
    try {
      const response = await fetch(`/api/intake/${intakeId}/forms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateIds }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to update forms");
      }

      setConsentForms((forms) =>
        selected
          ? [...forms, { id: template.id, template, submission: null }]
          : forms.filter((form) => form.template.id !== template.id)
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update forms");
    } finally {
      setSavingFormId(null);
    }
  };

  const consentFormHref = (path: string, templateId: string) => {
    const query = new URLSearchParams({
      clientId: intake?.client.id ?? "",
      templateId,
      intakeId,
      returnTo: `/intake/${intakeId}`,
    });
    return `${path}?${query.toString()}`;
  };

  const generateCarePlan = async () => {
    if (!intake) return;
    setIsGeneratingCarePlan(true);

    try {
      const response = await fetch("/api/care-plans/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: intake.client.id,
          intakeId,
          assessmentId: sourceId || undefined,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        if (sourceId) {
          router.push(`/clients/${intake.client.id}/care-plans/${data.carePlan.id}`);
          return;
        }
        // Refresh intake to get the new care plan
        fetchIntake();
        toast.success("Care plan generated successfully");
      } else {
        const errorMessage = data.error || "Failed to generate care plan";
        setError(errorMessage);
        toast.error(errorMessage);
      }
    } catch (err) {
      console.error("Failed to generate care plan:", err);
      setError("Failed to generate care plan");
      toast.error("Failed to generate care plan");
    } finally {
      setIsGeneratingCarePlan(false);
    }
  };

  const submitForApproval = async () => {
    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/intake/${intakeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PENDING_APPROVAL" }),
      });

      if (response.ok) {
        fetchIntake();
        toast.success("Submitted for approval");
      }
    } catch (err) {
      console.error("Failed to submit for approval:", err);
      toast.error("Failed to submit for approval");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClick = () => {
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/intake/${intakeId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        toast.success("Intake deleted");
        router.push("/intake");
      } else {
        const data = await response.json();
        const errorMessage = data.error || "Failed to delete intake";
        setError(errorMessage);
        toast.error(errorMessage);
        throw new Error(errorMessage);
      }
    } catch (err) {
      console.error("Failed to delete intake:", err);
      setError("Failed to delete intake");
      toast.error("Failed to delete intake");
      throw err;
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <Breadcrumb
          items={[
            { label: "Intake", href: "/intake" },
            { label: "Loading..." },
          ]}
        />
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (error || !intake) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <Breadcrumb
          items={[
            { label: "Intake", href: "/intake" },
            { label: "Not Found" },
          ]}
        />
        <Card>
          <CardContent className="pt-6">
            <div className="text-center py-8 text-error">
              <p>{error || "Intake not found"}</p>
              <Button variant="secondary" onClick={() => router.push("/intake")} className="mt-4">
                Back to Intakes
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const statusConfig = STATUS_CONFIG[intake.status] || STATUS_CONFIG.IN_PROGRESS;

  // Check step completion
  const isStep1Complete = true; // Client info is always complete if intake exists
  const completedAssessments = intake.assessments.filter((a) => a.status === "COMPLETED");
  const isStep2Complete = completedAssessments.length > 0; // At least one completed assessment
  const completedConsentForms = consentForms.filter((form) => form.submission !== null);
  const isStep3Complete =
    consentForms.length > 0 && completedConsentForms.length === consentForms.length;
  const latestCarePlan = intake.carePlans[0];
  const isStep4Complete = Boolean(latestCarePlan);
  const canSubmit = isStep1Complete && isStep2Complete && isStep3Complete && isStep4Complete;

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <Card>
            <CardHeader>
              <CardTitle>Client Information</CardTitle>
              <CardDescription>
                Review and verify the client's information
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-sm text-foreground-secondary">Name</p>
                  <p className="font-medium">
                    {intake.client.firstName} {intake.client.lastName}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-foreground-secondary">Date of Birth</p>
                  <p className="font-medium">
                    {intake.client.dateOfBirth
                      ? new Date(intake.client.dateOfBirth).toLocaleDateString()
                      : "Not provided"}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-foreground-secondary">Phone</p>
                  <p className="font-medium">{intake.client.phone || "Not provided"}</p>
                </div>
                <div>
                  <p className="text-sm text-foreground-secondary">Email</p>
                  <p className="font-medium">{intake.client.email || "Not provided"}</p>
                </div>
              </div>

              <div>
                <p className="text-sm text-foreground-secondary">Address</p>
                <p className="font-medium">
                  {intake.client.address
                    ? `${intake.client.address}, ${intake.client.city}, ${intake.client.state} ${intake.client.zipCode}`
                    : "Not provided"}
                </p>
              </div>

              <div className="pt-4 border-t">
                <h4 className="font-medium mb-3">Emergency Contact</h4>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <p className="text-sm text-foreground-secondary">Name</p>
                    <p className="font-medium">{intake.client.emergencyContact || "Not provided"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-foreground-secondary">Phone</p>
                    <p className="font-medium">{intake.client.emergencyPhone || "Not provided"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-foreground-secondary">Relationship</p>
                    <p className="font-medium">{intake.client.emergencyRelation || "Not provided"}</p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t">
                <h4 className="font-medium mb-3">Insurance</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-sm text-foreground-secondary">Medicaid ID</p>
                    <p className="font-medium">{intake.client.medicaidId || "Not provided"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-foreground-secondary">Insurance Info</p>
                    <p className="font-medium">{intake.client.insuranceInfo || "Not provided"}</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <Link href={`/clients/${intake.client.id}`}>
                  <Button variant="secondary">
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Edit Client Profile
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        );

      case 2:
        return (
          <Card>
            <CardHeader>
              <CardTitle>Assessment Template</CardTitle>
              <CardDescription>
                Choose the assessment instrument to use
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {availableTemplates.length === 0 ? (
                <div className="text-center py-8 text-foreground-secondary">
                  <ClipboardList className="mx-auto h-10 w-10 mb-3 opacity-50" />
                  <p>No assessments available.</p>
                </div>
              ) : (
                availableTemplates.map((template) => {
                  const existing = intake.assessments.find(
                    (a) => a.template.id === template.id
                  );
                  const isCompleted = existing?.status === "COMPLETED";
                  const totalItems = template.sections.reduce(
                    (sum, s) => sum + s.items.length,
                    0
                  );

                  return (
                    <div
                      key={template.id}
                      className={`p-4 rounded-lg border transition-colors ${
                        existing
                          ? isCompleted
                            ? "border-success bg-success/5"
                            : "border-warning bg-warning/5"
                          : "hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold">{template.name}{!template.isActive && " (previous version)"}</p>
                            {existing && (
                              <span
                                className={`text-xs px-2 py-0.5 rounded-full ${
                                  isCompleted
                                    ? "bg-success/10 text-success"
                                    : "bg-warning/10 text-warning"
                                }`}
                              >
                                {isCompleted ? "Completed" : "In Progress"}
                              </span>
                            )}
                          </div>
                          {template.description && (
                            <p className="text-sm text-foreground-secondary mt-1">
                              {template.description}
                            </p>
                          )}
                          <div className="flex items-center gap-4 mt-2 text-xs text-foreground-secondary">
                            <span>{template.sections.length} sections</span>
                            <span>{totalItems} items</span>
                          </div>
                          {existing && isCompleted && existing.totalScore !== null && (
                            <p className="text-sm text-success mt-2">
                              Score: {existing.totalScore}
                              {existing.template.maxScore && ` / ${existing.template.maxScore}`}
                              {existing.interpretation && ` - ${existing.interpretation}`}
                            </p>
                          )}
                        </div>
                        <div className="flex-shrink-0">
                          {existing ? (
                            <Link href={`/assessments/${existing.id}`}>
                              <Button variant="secondary" size="sm">
                                {isCompleted ? "View" : "Continue"}
                              </Button>
                            </Link>
                          ) : (
                            <Button size="sm" onClick={() => startAssessment(template.id)}>
                              <Plus className="mr-1 h-4 w-4" />
                              Start
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        );

      case 3: {
        // Forms selected earlier stay listed even if their template was disabled since
        const consentFormOptions = [
          ...availableConsentForms,
          ...consentForms
            .map((form) => form.template)
            .filter((template) => !availableConsentForms.some((t) => t.id === template.id)),
        ];

        return (
          <Card>
            <CardHeader>
              <CardTitle>Consent Forms</CardTitle>
              <CardDescription>
                Select the forms this client needs to complete, then fill them in or send a link
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {consentFormOptions.length === 0 ? (
                <div className="text-center py-8 text-foreground-secondary">
                  <FileText className="mx-auto h-10 w-10 mb-3 opacity-50" />
                  <p>No enabled client form templates.</p>
                  <Link href="/client-forms/templates" className="text-sm text-primary hover:underline">
                    Manage client form templates
                  </Link>
                </div>
              ) : (
                consentFormOptions.map((template) => {
                  const selected = consentForms.find((form) => form.template.id === template.id);
                  const submission = selected?.submission ?? null;

                  return (
                    <div
                      key={template.id}
                      className={`p-4 rounded-lg border transition-colors ${
                        submission
                          ? "border-success bg-success/5"
                          : selected
                          ? "border-warning bg-warning/5"
                          : "hover:border-primary/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3 flex-1">
                          <Checkbox
                            className="mt-1"
                            checked={Boolean(selected)}
                            disabled={Boolean(submission) || savingFormId === template.id}
                            onChange={(event) => toggleConsentForm(template, event.target.checked)}
                            aria-label={`Select ${template.name}`}
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-semibold">{template.name}</p>
                              {selected && (
                                <span
                                  className={`text-xs px-2 py-0.5 rounded-full ${
                                    submission
                                      ? "bg-success/10 text-success"
                                      : "bg-warning/10 text-warning"
                                  }`}
                                >
                                  {submission ? "Submitted" : "Pending"}
                                </span>
                              )}
                            </div>
                            {template.description && (
                              <p className="text-sm text-foreground-secondary mt-1">
                                {template.description}
                              </p>
                            )}
                            {submission && (
                              <p className="text-xs text-foreground-secondary mt-2">
                                Submitted {new Date(submission.submittedAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        </div>
                        {selected && (
                          <div className="flex flex-shrink-0 gap-2">
                            {submission ? (
                              <Link href={`/client-forms/${submission.id}`}>
                                <Button variant="secondary" size="sm">View</Button>
                              </Link>
                            ) : (
                              <>
                                {template.isPublic && (
                                  <Link href={consentFormHref("/client-forms/requests/new", template.id)}>
                                    <Button variant="secondary" size="sm">
                                      <ExternalLink className="mr-1 h-4 w-4" />
                                      Send link
                                    </Button>
                                  </Link>
                                )}
                                <Link href={consentFormHref("/client-forms/new", template.id)}>
                                  <Button size="sm">Fill</Button>
                                </Link>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {!isStep3Complete && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-warning/10 text-warning text-sm">
                  <AlertCircle className="h-4 w-4" />
                  <span>
                    {consentForms.length === 0
                      ? "Select at least one consent form."
                      : "Submit all selected consent forms before proceeding."}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        );
      }

      case 4:
        return (
          <Card>
            <CardHeader>
              <CardTitle>Care Plan</CardTitle>
              <CardDescription>
                Generate and review the care plan based on assessments
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {latestCarePlan ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Badge
                      className={
                        latestCarePlan.status === "CLINICAL_APPROVED"
                          ? "bg-success/10 text-success"
                          : "bg-warning/10 text-warning"
                      }
                    >
                      {latestCarePlan.status}
                    </Badge>
                    <Link href={`/clients/${intake.client.id}/care-plans/${latestCarePlan.id}`}>
                      <Button variant="secondary" size="sm">
                        Edit Care Plan
                      </Button>
                    </Link>
                  </div>
                  <div className="space-y-2">
                    {latestCarePlan.taskTemplates.map((task) => (
                      <div
                        key={task.id}
                        className="p-3 rounded-lg border flex items-center gap-3"
                      >
                        <Heart className="h-4 w-4 text-primary" />
                        <div>
                          <p className="font-medium">{task.taskName}</p>
                          <p className="text-sm text-foreground-secondary">
                            {task.category} - {task.frequency}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8">
                  <Heart className="mx-auto h-10 w-10 text-foreground-secondary/50 mb-3" />
                  <label className="block text-sm font-medium" htmlFor="plan-source">Care plan source</label>
                  <select id="plan-source" className="mt-2 rounded-md border p-2" value={sourceId}
                    onChange={event => setSourceId(event.target.value)}>
                    <option value="">Combined assessment scores</option>
                    {completedAssessments.map(a => (
                      <option key={a.id} value={a.id}>{a.template.name} · {new Date(a.startedAt).toLocaleDateString()}</option>
                    ))}
                  </select>
                  <Button
                    className="mt-4"
                    disabled={!isStep2Complete || isGeneratingCarePlan}
                    onClick={generateCarePlan}
                  >
                    {isGeneratingCarePlan ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Plus className="mr-2 h-4 w-4" />
                        Generate Care Plan
                      </>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );

      case 5:
        return (
          <Card>
            <CardHeader>
              <CardTitle>Review & Submit</CardTitle>
              <CardDescription>
                Review all information before submitting for approval
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Summary */}
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-lg bg-background-secondary">
                  <div className="flex items-center gap-3">
                    <User className="h-5 w-5" />
                    <span>Client Information</span>
                  </div>
                  {isStep1Complete ? (
                    <CheckCircle className="h-5 w-5 text-success" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-warning" />
                  )}
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-background-secondary">
                  <div className="flex items-center gap-3">
                    <ClipboardList className="h-5 w-5" />
                    <span>
                      Assessments ({completedAssessments.length} completed)
                    </span>
                  </div>
                  {isStep2Complete ? (
                    <CheckCircle className="h-5 w-5 text-success" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-warning" />
                  )}
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-background-secondary">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5" />
                    <span>
                      Consent Forms ({completedConsentForms.length}/{consentForms.length} submitted)
                    </span>
                  </div>
                  {isStep3Complete ? (
                    <CheckCircle className="h-5 w-5 text-success" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-warning" />
                  )}
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-background-secondary">
                  <div className="flex items-center gap-3">
                    <Heart className="h-5 w-5" />
                    <span>Care Plan</span>
                  </div>
                  {isStep4Complete ? (
                    <CheckCircle className="h-5 w-5 text-success" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-warning" />
                  )}
                </div>
              </div>

              {canSubmit ? (
                <div className="p-4 rounded-lg bg-success/10 text-success">
                  <p className="font-medium">Ready for submission</p>
                  <p className="text-sm mt-1">
                    All required steps have been completed. You can now submit this intake for approval.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-warning/10 text-warning">
                  <p className="font-medium">Not ready for submission</p>
                  <p className="text-sm mt-1">
                    Please complete all required steps before submitting.
                  </p>
                </div>
              )}

              {intake.status === "PENDING_APPROVAL" && (
                <div className="p-4 rounded-lg bg-primary/10 text-primary">
                  <p className="font-medium">Pending Approval</p>
                  <p className="text-sm mt-1">
                    This intake has been submitted and is waiting for approval.
                  </p>
                </div>
              )}

              {intake.status === "APPROVED" && (
                <div className="p-4 rounded-lg bg-success/10 text-success">
                  <p className="font-medium">Approved</p>
                  <p className="text-sm mt-1">
                    This intake has been approved. The client is ready for service.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Breadcrumb
        items={[
          { label: "Intake", href: "/intake" },
          { label: `${intake.client.firstName} ${intake.client.lastName}` },
        ]}
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Intake: {intake.client.firstName} {intake.client.lastName}
          </h1>
          <Badge className={statusConfig.color}>{statusConfig.label}</Badge>
        </div>
        <Button
          variant="secondary"
          onClick={handleDeleteClick}
          disabled={isDeleting}
          className="text-error hover:bg-error/10"
        >
          {isDeleting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Trash2 className="mr-2 h-4 w-4" />
          )}
          Delete
        </Button>
      </div>

      {/* Step Navigation */}
      <div className="flex items-center justify-between">
        {WIZARD_STEPS.map((step, index) => {
          const StepIcon = step.icon;
          const isActive = currentStep === step.id;
          const isComplete =
            (step.id === 1 && isStep1Complete) ||
            (step.id === 2 && isStep2Complete) ||
            (step.id === 3 && isStep3Complete) ||
            (step.id === 4 && isStep4Complete) ||
            (step.id === 5 && intake.status === "APPROVED");

          return (
            <React.Fragment key={step.id}>
              <button
                onClick={() => updateStep(step.id)}
                className={`flex flex-col items-center gap-2 p-3 rounded-lg transition-colors ${
                  isActive
                    ? "bg-primary/10"
                    : "hover:bg-background-secondary"
                }`}
              >
                <div
                  className={`p-2 rounded-full ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : isComplete
                      ? "bg-success text-success-foreground"
                      : "bg-background-secondary"
                  }`}
                >
                  {isComplete && !isActive ? (
                    <CheckCircle className="h-5 w-5" />
                  ) : (
                    <StepIcon className="h-5 w-5" />
                  )}
                </div>
                <span
                  className={`text-xs font-medium ${
                    isActive ? "text-primary" : "text-foreground-secondary"
                  }`}
                >
                  {step.name}
                </span>
              </button>
              {index < WIZARD_STEPS.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 ${
                    isComplete ? "bg-success" : "bg-border"
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Step Content */}
      {renderStepContent()}

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between">
        <Button
          variant="secondary"
          onClick={handlePrevious}
          disabled={currentStep === 1}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Previous
        </Button>

        {currentStep === 5 ? (
          <Button
            onClick={submitForApproval}
            disabled={!canSubmit || isSubmitting || intake.status !== "IN_PROGRESS"}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <CheckCircle className="mr-2 h-4 w-4" />
                Submit for Approval
              </>
            )}
          </Button>
        ) : (
          <Button onClick={handleNext}>
            Next
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Delete Intake Modal */}
      <ConfirmActionModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteConfirm}
        variant="danger"
        title="Delete Intake"
        description="Are you sure you want to delete this intake?"
        itemName={intake ? `${intake.client.firstName} ${intake.client.lastName}` : undefined}
        warningText="This action cannot be undone."
        confirmText="Delete"
      />
    </div>
  );
}
