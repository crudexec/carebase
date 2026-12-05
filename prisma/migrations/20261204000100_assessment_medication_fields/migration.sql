UPDATE "AssessmentTemplateItem" AS item
SET "responseType" = 'MEDICATION_LIST', "updatedAt" = CURRENT_TIMESTAMP
FROM "AssessmentTemplateSection" AS section
WHERE item."sectionId" = section.id
  AND item."responseType" = 'TEXT_LONG'
  AND (section."templateId", item.code) IN (
    ('carebase-skilled-nursing-v2', 'NURSING_MEDICATIONS'),
    ('carebase-care-planning-v1', 'CPA_MEDICATIONS')
  );
