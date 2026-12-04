-- Install a separate revision so historical assessments keep their item IDs,
-- including assessments created before template snapshots were available.
DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "AssessmentTemplate" WHERE id = 'carebase-skilled-nursing-v2') THEN
    RETURN;
  END IF;

  INSERT INTO "AssessmentTemplate" (id, name, description, version, "isActive", "displayOrder", "scoringMethod", "updatedAt")
  VALUES ('carebase-skilled-nursing-v2', 'Skilled Nursing Assessment',
          'Assess home health nursing needs and generate an editable CMS-485 plan of care.',
          2, true, 4, 'CUSTOM', CURRENT_TIMESTAMP);

  INSERT INTO "AssessmentTemplateSection" (id, "templateId", "displayOrder", "sectionType", title, description, "scoringMethod", "updatedAt")
  SELECT 'cb-sn-v2-section-' || position, 'carebase-skilled-nursing-v2', position,
         kind::"AssessmentSectionType", title, description, scoring::"ScoringMethod", CURRENT_TIMESTAMP
  FROM (VALUES
    (1, 'NURSING_VITALS', 'Vital Signs', 'Current vital signs', NULL),
    (2, 'PAIN', 'Pain Assessment', 'Current pain status', NULL),
    (3, 'NURSING_CARDIOPULMONARY', 'Cardiopulmonary Assessment', 'Heart and lung assessment', NULL),
    (4, 'NURSING_NEUROLOGICAL', 'Neurological Assessment', 'Mental and neurological status', NULL),
    (5, 'NURSING_SKIN', 'Skin Assessment', 'Skin integrity and wound status', NULL),
    (6, 'FALL_RISK', 'Fall Risk Assessment', 'Fall risk factors', 'SUM'),
    (7, 'NURSING_TREATMENT_PLAN', 'Care Plan Summary', 'Nursing care priorities and plan', NULL),
    (8, 'CUSTOM', 'Certification and diagnoses', 'Use documented dates and diagnoses for this episode.', NULL),
    (9, 'CUSTOM', 'Medications, supplies and daily care', 'Document the current regimen and the assistance needed at home.', NULL),
    (10, 'CUSTOM', 'Treatment details, goals and discharge', 'Specify the services and outcomes to include in the draft plan.', NULL)
  ) AS sections(position, kind, title, description, scoring);

  INSERT INTO "AssessmentTemplateItem" (id, "sectionId", "displayOrder", code, question, description, "responseType",
                                        "isRequired", "responseOptions", "minValue", "maxValue", "scoreMapping", "showIf", "updatedAt")
  SELECT 'cb-sn-v2-' || code, 'cb-sn-v2-section-' || section, position, code, question, description,
         kind::"AssessmentResponseType", required, options::jsonb, minimum, maximum, scores::jsonb, visibility::jsonb, CURRENT_TIMESTAMP
  FROM (VALUES
    (1, 1, 'NURSING_BP_SYSTOLIC', 'Blood Pressure - Systolic', NULL, 'NUMBER', true, NULL, NULL, NULL, NULL, NULL),
    (1, 2, 'NURSING_BP_DIASTOLIC', 'Blood Pressure - Diastolic', NULL, 'NUMBER', true, NULL, NULL, NULL, NULL, NULL),
    (1, 3, 'NURSING_PULSE', 'Pulse (beats/min)', NULL, 'NUMBER', true, NULL, NULL, NULL, NULL, NULL),
    (1, 4, 'NURSING_PULSE_RHYTHM', 'Pulse Rhythm', NULL, 'SINGLE_CHOICE', true, '[{"value":"regular","label":"Regular"},{"value":"irregular","label":"Irregular"}]', NULL, NULL, NULL, NULL),
    (1, 5, 'NURSING_RESPIRATIONS', 'Respirations (breaths/min)', NULL, 'NUMBER', true, NULL, NULL, NULL, NULL, NULL),
    (1, 6, 'NURSING_TEMP', 'Temperature (F)', NULL, 'NUMBER', true, NULL, NULL, NULL, NULL, NULL),
    (1, 7, 'NURSING_O2_SAT', 'Oxygen Saturation (%)', NULL, 'NUMBER', false, NULL, NULL, NULL, NULL, NULL),
    (1, 8, 'NURSING_WEIGHT', 'Weight (lbs)', NULL, 'NUMBER', false, NULL, NULL, NULL, NULL, NULL),
    (2, 1, 'NURSING_PAIN_PRESENT', 'Is pain present?', NULL, 'YES_NO', true, NULL, NULL, NULL, NULL, NULL),
    (2, 2, 'NURSING_PAIN_LEVEL', 'Pain Level (0-10)', NULL, 'SCALE', false, NULL, 0, 10, NULL, '{"itemCode":"NURSING_PAIN_PRESENT","value":true}'),
    (2, 3, 'NURSING_PAIN_LOCATION', 'Pain Location(s)', NULL, 'TEXT', false, NULL, NULL, NULL, NULL, '{"itemCode":"NURSING_PAIN_PRESENT","value":true}'),
    (2, 4, 'NURSING_PAIN_MANAGEMENT', 'Current Pain Management', NULL, 'TEXT', false, NULL, NULL, NULL, NULL, '{"itemCode":"NURSING_PAIN_PRESENT","value":true}'),
    (3, 1, 'NURSING_HEART_SOUNDS', 'Heart Sounds', NULL, 'SINGLE_CHOICE', true, '[{"value":"normal","label":"Normal S1/S2"},{"value":"murmur","label":"Murmur present"},{"value":"irregular","label":"Irregular rhythm"},{"value":"s3_s4","label":"S3/S4 present"}]', NULL, NULL, NULL, NULL),
    (3, 2, 'NURSING_LUNG_SOUNDS', 'Lung Sounds', NULL, 'SINGLE_CHOICE', true, '[{"value":"clear","label":"Clear bilaterally"},{"value":"diminished","label":"Diminished"},{"value":"crackles","label":"Crackles/Rales"},{"value":"wheezes","label":"Wheezes"},{"value":"rhonchi","label":"Rhonchi"}]', NULL, NULL, NULL, NULL),
    (3, 3, 'NURSING_EDEMA', 'Edema Present', NULL, 'YES_NO', true, NULL, NULL, NULL, NULL, NULL),
    (3, 4, 'NURSING_EDEMA_LOCATION', 'Edema Location and Severity', NULL, 'TEXT', false, NULL, NULL, NULL, NULL, '{"itemCode":"NURSING_EDEMA","value":true}'),
    (3, 5, 'NURSING_DYSPNEA', 'Dyspnea', NULL, 'SINGLE_CHOICE', true, '[{"value":"none","label":"None"},{"value":"exertion","label":"With exertion"},{"value":"minimal","label":"With minimal exertion"},{"value":"rest","label":"At rest"}]', NULL, NULL, NULL, NULL),
    (4, 1, 'NURSING_LOC', 'Level of Consciousness', NULL, 'SINGLE_CHOICE', true, '[{"value":"alert","label":"Alert and oriented"},{"value":"confused","label":"Confused"},{"value":"lethargic","label":"Lethargic"},{"value":"obtunded","label":"Obtunded"},{"value":"unresponsive","label":"Unresponsive"}]', NULL, NULL, NULL, NULL),
    (4, 2, 'NURSING_ORIENTATION', 'Orientation', NULL, 'MULTIPLE_CHOICE', true, '[{"value":"person","label":"Person"},{"value":"place","label":"Place"},{"value":"time","label":"Time"},{"value":"situation","label":"Situation"}]', NULL, NULL, NULL, NULL),
    (4, 3, 'NURSING_PUPILS', 'Pupils', NULL, 'SINGLE_CHOICE', true, '[{"value":"perrla","label":"PERRLA (normal)"},{"value":"sluggish","label":"Sluggish reaction"},{"value":"unequal","label":"Unequal"},{"value":"fixed","label":"Fixed/Non-reactive"}]', NULL, NULL, NULL, NULL),
    (4, 4, 'NURSING_MOTOR_STRENGTH', 'Motor Strength', NULL, 'SINGLE_CHOICE', true, '[{"value":"normal","label":"Normal/Equal bilateral"},{"value":"weakness_left","label":"Left-sided weakness"},{"value":"weakness_right","label":"Right-sided weakness"},{"value":"weakness_bilateral","label":"Bilateral weakness"}]', NULL, NULL, NULL, NULL),
    (5, 1, 'NURSING_SKIN_INTEGRITY', 'Skin Integrity', NULL, 'SINGLE_CHOICE', true, '[{"value":"intact","label":"Intact"},{"value":"impaired","label":"Impaired"}]', NULL, NULL, NULL, NULL),
    (5, 2, 'NURSING_SKIN_COLOR', 'Skin Color', NULL, 'SINGLE_CHOICE', true, '[{"value":"normal","label":"Normal for ethnicity"},{"value":"pale","label":"Pale"},{"value":"cyanotic","label":"Cyanotic"},{"value":"jaundiced","label":"Jaundiced"},{"value":"flushed","label":"Flushed"}]', NULL, NULL, NULL, NULL),
    (5, 3, 'NURSING_WOUNDS', 'Wounds Present', NULL, 'YES_NO', true, NULL, NULL, NULL, NULL, NULL),
    (5, 4, 'NURSING_WOUND_DESCRIPTION', 'Wound Description', 'Include: Location, size, stage, drainage, treatment', 'TEXT', false, NULL, NULL, NULL, NULL, '{"itemCode":"NURSING_WOUNDS","value":true}'),
    (5, 5, 'NURSING_BRADEN_SCORE', 'Braden Scale Score (if applicable)', '6-23, lower = higher risk', 'NUMBER', false, NULL, NULL, NULL, NULL, NULL),
    (6, 1, 'NURSING_FALL_HISTORY', 'History of falls (past 6 months)', NULL, 'YES_NO', true, NULL, NULL, NULL, '{"true":1,"false":0}', NULL),
    (6, 2, 'NURSING_FALL_GAIT', 'Gait/balance problems', NULL, 'YES_NO', true, NULL, NULL, NULL, '{"true":1,"false":0}', NULL),
    (6, 3, 'NURSING_FALL_MEDICATIONS', 'High-risk medications (sedatives, BP meds, etc.)', NULL, 'YES_NO', true, NULL, NULL, NULL, '{"true":1,"false":0}', NULL),
    (6, 4, 'NURSING_FALL_VISION', 'Vision impairment', NULL, 'YES_NO', true, NULL, NULL, NULL, '{"true":1,"false":0}', NULL),
    (6, 5, 'NURSING_FALL_COGNITION', 'Cognitive impairment', NULL, 'YES_NO', true, NULL, NULL, NULL, '{"true":1,"false":0}', NULL),
    (6, 6, 'NURSING_FALL_AGE', 'Age 65 or older', NULL, 'YES_NO', true, NULL, NULL, NULL, '{"true":1,"false":0}', NULL),
    (7, 1, 'NURSING_PRIORITY_PROBLEMS', 'Priority Nursing Problems', NULL, 'TEXT', true, NULL, NULL, NULL, NULL, NULL),
    (7, 2, 'NURSING_INTERVENTIONS', 'Planned Nursing Interventions', NULL, 'MULTIPLE_CHOICE', true, '[{"value":"vital_signs","label":"Vital Signs Monitoring"},{"value":"medication_mgmt","label":"Medication Management"},{"value":"wound_care","label":"Wound Care"},{"value":"disease_mgmt","label":"Disease Management Education"},{"value":"pain_mgmt","label":"Pain Management"},{"value":"fall_prevention","label":"Fall Prevention"},{"value":"nutrition","label":"Nutrition/Hydration"},{"value":"catheter_care","label":"Catheter/Ostomy Care"},{"value":"iv_therapy","label":"IV Therapy"},{"value":"lab_monitoring","label":"Lab Monitoring"}]', NULL, NULL, NULL, NULL),
    (7, 3, 'NURSING_VISIT_FREQUENCY', 'Skilled nursing visit frequency and duration', NULL, 'TEXT', true, NULL, NULL, NULL, NULL, NULL),
    (7, 4, 'NURSING_HOMEBOUND', 'Homebound Status Justification', NULL, 'TEXT', true, NULL, NULL, NULL, NULL, NULL),
    (8, 1, 'NURSING_SOC_DATE', 'Start of care date', NULL, 'DATE', false, NULL, NULL, NULL, NULL, NULL),
    (8, 2, 'NURSING_CERT_START', 'Certification period start', NULL, 'DATE', false, NULL, NULL, NULL, NULL, NULL),
    (8, 3, 'NURSING_CERT_END', 'Certification period end', NULL, 'DATE', false, NULL, NULL, NULL, NULL, NULL),
    (8, 4, 'NURSING_PRINCIPAL_DIAGNOSIS', 'Principal diagnosis for home care', NULL, 'ICD10_DIAGNOSIS', false, '{"diagnosisRole":"PRIMARY"}', NULL, NULL, NULL, NULL),
    (8, 6, 'NURSING_PRINCIPAL_DATE', 'Principal diagnosis onset or exacerbation date', NULL, 'DATE', false, NULL, NULL, NULL, NULL, NULL),
    (8, 7, 'NURSING_SURGERY', 'Pertinent surgical procedure', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (8, 8, 'NURSING_SURGERY_CODE', 'Procedure code and coding system', NULL, 'TEXT_SHORT', false, NULL, NULL, NULL, NULL, NULL),
    (8, 9, 'NURSING_SURGERY_DATE', 'Procedure date', NULL, 'DATE', false, NULL, NULL, NULL, NULL, NULL),
    (8, 10, 'NURSING_OTHER_DIAGNOSES', 'Other pertinent diagnoses', NULL, 'ICD10_DIAGNOSIS', false, '{"diagnosisRole":"SECONDARY"}', NULL, NULL, NULL, NULL),
    (8, 12, 'NURSING_OTHER_DATES', 'Other diagnosis dates (in diagnosis order)', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (9, 1, 'NURSING_MEDICATIONS', 'Reviewed medications with dose, route, frequency and recent changes', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (9, 2, 'NURSING_ALLERGIES', 'Allergies and reactions', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (9, 3, 'NURSING_DME', 'Equipment and supplies used or needed', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (9, 4, 'NURSING_SAFETY', 'Safety measures and precautions', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (9, 5, 'NURSING_NUTRITION', 'Diet, hydration and nutritional requirements', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (9, 6, 'NURSING_LIMITATIONS', 'Functional limitations', NULL, 'MULTIPLE_CHOICE', false, '[{"value":"Amputation","label":"Amputation"},{"value":"Bowel/bladder incontinence","label":"Bowel/bladder incontinence"},{"value":"Contracture","label":"Contracture"},{"value":"Hearing","label":"Hearing"},{"value":"Paralysis","label":"Paralysis"},{"value":"Endurance","label":"Endurance"},{"value":"Ambulation","label":"Ambulation"},{"value":"Speech","label":"Speech"},{"value":"Legally blind","label":"Legally blind"},{"value":"Dyspnea with minimal exertion","label":"Dyspnea with minimal exertion"},{"value":"Other","label":"Other"}]', NULL, NULL, NULL, NULL),
    (9, 7, 'NURSING_ADL', 'Assistance needed with daily activities, transfers and mobility', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (9, 8, 'NURSING_ACTIVITIES', 'Activities permitted', NULL, 'MULTIPLE_CHOICE', false, '[{"value":"Complete bedrest","label":"Complete bedrest"},{"value":"Bedrest with bathroom privileges","label":"Bedrest with bathroom privileges"},{"value":"Up as tolerated","label":"Up as tolerated"},{"value":"Transfer bed/chair","label":"Transfer bed/chair"},{"value":"Exercises prescribed","label":"Exercises prescribed"},{"value":"Partial weight bearing","label":"Partial weight bearing"},{"value":"Independent at home","label":"Independent at home"},{"value":"Crutches","label":"Crutches"},{"value":"Cane","label":"Cane"},{"value":"Wheelchair","label":"Wheelchair"},{"value":"Walker","label":"Walker"},{"value":"No restrictions","label":"No restrictions"},{"value":"Other","label":"Other"}]', NULL, NULL, NULL, NULL),
    (9, 9, 'NURSING_OTHER_ACTIVITIES', 'Other permitted activities or restrictions', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (9, 10, 'NURSING_MENTAL_STATUS', 'Mental status findings for the plan', NULL, 'MULTIPLE_CHOICE', false, '[{"value":"Oriented","label":"Oriented"},{"value":"Comatose","label":"Comatose"},{"value":"Forgetful","label":"Forgetful"},{"value":"Depressed","label":"Depressed"},{"value":"Disoriented","label":"Disoriented"},{"value":"Lethargic","label":"Lethargic"},{"value":"Agitated","label":"Agitated"},{"value":"Other","label":"Other"}]', NULL, NULL, NULL, NULL),
    (9, 11, 'NURSING_PROGNOSIS', 'Documented prognosis', NULL, 'SINGLE_CHOICE', false, '[{"value":"Poor","label":"Poor"},{"value":"Guarded","label":"Guarded"},{"value":"Fair","label":"Fair"},{"value":"Good","label":"Good"},{"value":"Excellent","label":"Excellent"}]', NULL, NULL, NULL, NULL),
    (10, 1, 'NURSING_TREATMENT_DETAILS', 'Patient-specific treatments and teaching by discipline, including amount, frequency and duration', NULL, 'TEXT_LONG', true, NULL, NULL, NULL, NULL, NULL),
    (10, 2, 'NURSING_GOALS', 'Measurable patient goals, baseline, target and expected achievement date', NULL, 'TEXT_LONG', true, NULL, NULL, NULL, NULL, NULL),
    (10, 3, 'NURSING_REHAB_POTENTIAL', 'Rehabilitation potential and factors affecting progress', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (10, 4, 'NURSING_DISCHARGE', 'Discharge criteria, follow-up and transition arrangements', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (10, 5, 'NURSING_CAREGIVER', 'Caregiver availability, ability and training needs', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL),
    (10, 6, 'NURSING_PREFERENCES', 'Patient preferences for care', NULL, 'TEXT_LONG', false, NULL, NULL, NULL, NULL, NULL)
  ) AS items(section, position, code, question, description, kind, required, options, minimum, maximum, scores, visibility);

  UPDATE "AssessmentTemplate" t SET "isActive" = false, "updatedAt" = CURRENT_TIMESTAMP
  WHERE t.name = 'Skilled Nursing Assessment' AND t.version = 1
    AND t."companyId" IS NULL AND t."stateConfigId" IS NULL
    AND EXISTS (SELECT 1 FROM "AssessmentTemplateSection" s JOIN "AssessmentTemplateItem" i ON i."sectionId" = s.id
                WHERE s."templateId" = t.id AND s."sectionType" = 'NURSING_TREATMENT_PLAN' AND i.code = 'NURSING_INTERVENTIONS');
END
$migration$;
