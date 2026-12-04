import { render, screen, within } from "@testing-library/react";
import { AssessmentRenderer } from "@/components/assessments/assessment-renderer";

const questions = [
  ["NURSING_INTERVENTIONS", "Planned interventions", "TEXT_LONG"],
  ["NURSING_GOALS", "Measurable goals", "TEXT_LONG"],
  ["NURSING_PRINCIPAL_DIAGNOSIS", "Principal diagnosis", "ICD10_DIAGNOSIS"],
  ["NURSING_HOMEBOUND", "Homebound status", "TEXT_LONG"],
  ["IMAGE", "Photo", "PHOTO"],
];

const template = {
  id: "carebase-skilled-nursing-v2", name: "Skilled Nursing Assessment", description: null, maxScore: null,
  sections: [{
    id: "test-section", title: "Nursing findings", description: null, sectionType: "CUSTOM", displayOrder: 1,
    items: questions.map(([code, question, responseType], displayOrder) => ({
      id: code, code, question, responseType, displayOrder, description: null, responseOptions: null,
      minValue: null, maxValue: null, isRequired: false,
    })),
  }],
};

function questionLabel(question: string) {
  return within(screen.getByText(question, { selector: "label" }).parentElement!);
}

test("shows the care plan destination before entry and keeps it visible during review", () => {
  Element.prototype.scrollTo = jest.fn();
  const view = render(<AssessmentRenderer template={template} carePlanSource="nursing" responses={[]} />);
  for (const [question, box] of [["Planned interventions", "21"], ["Measurable goals", "22"], ["Principal diagnosis", "11"]]) {
    expect(questionLabel(question).getByText(`Care plan · Box ${box}`)).toBeVisible();
  }
  expect(questionLabel("Homebound status").getByText("Care plan · Addendum")).toBeVisible();
  expect(questionLabel("Photo").queryByText(/care plan/i)).toBeNull();
  view.rerender(<AssessmentRenderer template={template} carePlanSource="other" responses={[]} isReadOnly />);
  expect(questionLabel("Planned interventions").getByText("Care plan · Addendum")).toBeVisible();
  expect(screen.queryByText(/Care plan · Box/)).toBeNull();
});
