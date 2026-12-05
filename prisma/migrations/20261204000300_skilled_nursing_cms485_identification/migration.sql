INSERT INTO "AssessmentTemplateItem"
  (id, "sectionId", code, question, "responseType", "displayOrder", "isRequired", "responseOptions", "updatedAt")
SELECT 'cb-sn-v2-' || item.code, section.id, item.code, item.question,
       item.kind::"AssessmentResponseType", item.position, false, item.options::jsonb, CURRENT_TIMESTAMP
FROM "AssessmentTemplateSection" AS section
CROSS JOIN (VALUES
  (13, 'NURSING_HI_CLAIM_NUMBER', 'Patient’s HI claim number', 'TEXT_SHORT', NULL),
  (14, 'NURSING_MEDICAL_RECORD_NUMBER', 'Medical record number', 'TEXT_SHORT', NULL),
  (15, 'NURSING_PROVIDER_NUMBER', 'Agency provider number', 'TEXT_SHORT', NULL),
  (16, 'NURSING_PATIENT_SEX', 'Patient sex', 'SINGLE_CHOICE', '[{"value":"M","label":"M"},{"value":"F","label":"F"}]'),
  (17, 'NURSING_VERBAL_SOC_DATE', 'Date of verbal start-of-care order, if applicable', 'DATE', NULL)
) AS item(position, code, question, kind, options)
WHERE section.id = 'cb-sn-v2-section-8' AND section."templateId" = 'carebase-skilled-nursing-v2'
ON CONFLICT ("sectionId", code) DO NOTHING;
