BEGIN;

INSERT INTO "AssessmentTemplate" (id, name, description, "displayOrder", "scoringMethod", "updatedAt")
VALUES ('carebase-care-planning-v1', 'Standard Care Planning Assessment',
        'Document care needs, patient goals and planned services to generate a draft plan of care.',
        -1, 'CUSTOM', CURRENT_TIMESTAMP);

INSERT INTO "AssessmentTemplateSection" (id, "templateId", "sectionType", title, "displayOrder", "updatedAt")
VALUES
  ('cb-cpa-clinical', 'carebase-care-planning-v1', 'CUSTOM', 'Clinical findings', 1, CURRENT_TIMESTAMP),
  ('cb-cpa-support', 'carebase-care-planning-v1', 'CUSTOM', 'Function and support', 2, CURRENT_TIMESTAMP),
  ('cb-cpa-plan', 'carebase-care-planning-v1', 'CUSTOM', 'Goals and planned services', 3, CURRENT_TIMESTAMP);

INSERT INTO "AssessmentTemplateItem" (id, "sectionId", code, question, "isRequired", "displayOrder", "responseType", "updatedAt")
SELECT 'cb-cpa-' || code, section, code, question, required, position, 'TEXT_LONG', CURRENT_TIMESTAMP
FROM (VALUES
  ('cb-cpa-clinical', 'CPA_FINDINGS', 'Reason for care and priority clinical findings', true, 1),
  ('cb-cpa-clinical', 'CPA_MEDICATIONS', 'Current medications as reviewed', false, 2),
  ('cb-cpa-clinical', 'CPA_ALLERGIES', 'Documented allergies and reactions', false, 3),
  ('cb-cpa-clinical', 'CPA_NUTRITION', 'Nutritional requirements', false, 4),
  ('cb-cpa-support', 'CPA_FUNCTION', 'Functional limitations and assistance needed', false, 1),
  ('cb-cpa-support', 'CPA_COGNITION', 'Cognitive status', false, 2),
  ('cb-cpa-support', 'CPA_EQUIPMENT', 'Equipment and supplies used or needed', false, 3),
  ('cb-cpa-support', 'CPA_SAFETY', 'Safety measures', false, 4),
  ('cb-cpa-support', 'CPA_CAREGIVER', 'Caregiver support and training needs', false, 5),
  ('cb-cpa-support', 'CPA_PREFERENCES', 'Patient preferences for care', false, 6),
  ('cb-cpa-plan', 'CPA_GOALS', 'Patient goals and expected outcomes', true, 1),
  ('cb-cpa-plan', 'CPA_INTERVENTIONS', 'Planned interventions and responsible discipline', true, 2),
  ('cb-cpa-plan', 'CPA_FREQUENCY', 'Planned visit frequency and duration', false, 3),
  ('cb-cpa-plan', 'CPA_DISCHARGE', 'Discharge plan and criteria', false, 4)
) AS items(section, code, question, required, position);

COMMIT;
