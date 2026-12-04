export function isSkilledNursingAssessment(template: {
  id: string;
  name: string;
  version: number;
  companyId: string | null;
  stateConfigId: string | null;
}) {
  // The original shared seed assigned a different ID on each installation.
  return template.id === "carebase-skilled-nursing-v2" || (
    template.name === "Skilled Nursing Assessment" &&
    template.version === 1 &&
    template.companyId === null &&
    template.stateConfigId === null
  );
}
