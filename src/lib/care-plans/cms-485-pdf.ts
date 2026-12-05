import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { formatMedicationList } from "../medications/medication-list";
import { activities, limitations, mentalStates, prognoses } from "./cms-485";

type Data = Record<string, unknown>;
const date = (value: string) =>
  value.replace(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/, "$2/$3/$1");

// Coordinates in points from the top left of the official print-aligned CMS-485.
export async function renderCms485(
  data: Data,
  status: string,
  planNumber: string | null,
) {
  const doc = await PDFDocument.load(
    await readFile(path.join(process.cwd(), "public/forms/cms-485.pdf")),
  );
  const form = doc.getForm();
  const exhibit = form.getFieldMaybe("Exhibit 31");
  if (exhibit) form.removeField(exhibit);
  const page = doc.getPages()[0];
  doc.setTitle("Home Health Certification and Plan of Care (CMS-485)");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let extendedFont: typeof font | undefined;
  const strings = Object.values(data)
    .flat()
    .filter(
      (v): v is string => typeof v === "string" && !v.startsWith("data:image/"),
    );
  if (strings.some((v) => /[^\x20-\x7E\s]/.test(v))) {
    doc.registerFontkit(fontkit);
    extendedFont = await doc.embedFont(
      await readFile(path.join(process.cwd(), "public/fonts/manrope-bold.ttf")),
      { subset: true },
    );
  }
  const textFont = extendedFont ?? font;
  const value = (key: string) =>
    typeof data[key] === "string" ? (data[key] as string).trim() : "";
  const appendices: { label: string; text: string }[] = [];

  function wrap(text: string, width: number, size: number) {
    const lines: string[] = [];
    for (const paragraph of text.replace(/\r/g, "").split("\n")) {
      let line = "";
      for (const word of paragraph.trim().split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (textFont.widthOfTextAtSize(next, size) <= width) {
          line = next;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const ch of word) {
          if (textFont.widthOfTextAtSize(line + ch, size) > width && line) {
            lines.push(line);
            line = "";
          }
          line += ch;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  function box(
    label: string,
    text: string,
    x: number,
    top: number,
    width: number,
    rows = 1,
    size = 8,
  ) {
    if (!text) return;
    const lines = wrap(text, width, size);
    if (lines.length > rows) {
      appendices.push({ label, text });
      lines.splice(rows - 1, Infinity, "See addendum");
    }
    lines.forEach((line, i) =>
      page.drawText(line, {
        x,
        y: 792 - top - i * (size + 2),
        size,
        font: textFont,
      }),
    );
  }
  function check(key: string, options: string[], points: number[][]) {
    const selected = Array.isArray(data[key])
      ? (data[key] as string[])
      : [value(key)];
    for (const choice of selected.filter(Boolean)) {
      const index = options.indexOf(choice);
      if (index < 0) {
        appendices.push({ label: key, text: choice });
        continue;
      }
      const [x, y] = points[index];
      page.drawText("X", { x, y: 792 - y, size: 8, font });
    }
  }
  async function signature(key: string, x: number, y: number, height: number) {
    const image = value(key);
    if (!image) return;
    if (!image.startsWith("data:image/png;base64,"))
      throw new Error("Invalid signature image for CMS-485");
    const png = await doc.embedPng(image);
    const scaled = png.scaleToFit(160, height);
    page.drawImage(png, { x, y: 792 - y - scaled.height, ...scaled });
  }
  box("Plan status", status.replaceAll("_", " "), 235, 23, 150);
  box("1. HI claim number", value("hiClaim"), 13, 64, 120);
  box("2. Start of care", date(value("effectiveDate")), 139, 64, 80);
  box("3. Period from", date(value("certStartDate")), 255, 65, 54, 1, 7);
  box("3. Period to", date(value("certEndDate")), 328, 65, 74, 1, 7);
  box("4. Medical record", value("medicalRecord"), 410, 64, 95);
  box("5. Provider number", value("providerNumber"), 512, 64, 72);
  box("6. Patient", value("patient"), 13, 90, 275, 4);
  box("7. Provider", value("provider"), 297, 90, 286, 4);
  box("8. Birth date", date(value("birthDate")), 69, 137, 125);
  check(
    "sex",
    ["M", "F"],
    [
      [235, 137],
      [264, 137],
    ],
  );
  box("10. Medications", formatMedicationList(value("medications")), 297, 149, 286, 10);
  // The source form labels the narrow code columns ICD-9-CM. Keep contemporary
  // codes explicitly identified in the diagnosis description instead.
  const diagnosis = (key: string, description: string) =>
    [
      value(key) && "ICD-10-CM: " + value(key).split("\n").join(", "),
      value(description),
    ]
      .filter(Boolean)
      .join(" · ");
  box(
    "11. Principal diagnosis",
    diagnosis("principalCode", "principalDiagnosis"),
    70,
    161,
    160,
  );
  box("11. Date", date(value("principalDate")), 235, 161, 55, 1, 7);
  box(
    "12. Surgical procedure",
    [value("surgeryCode"), value("surgery")].filter(Boolean).join(" · "),
    70,
    185,
    160,
  );
  box("12. Date", date(value("surgeryDate")), 235, 185, 55, 1, 7);
  box("13. Dates", value("otherDates"), 235, 210, 55, 4, 7);
  box(
    "13. Other diagnoses",
    diagnosis("otherCodes", "otherDiagnoses"),
    70,
    210,
    160,
    4,
  );
  box("14. DME and supplies", value("dmeSupplies"), 13, 269, 277);
  box("15. Safety measures", value("safetyMeasures"), 297, 269, 286);
  box("16. Nutrition", value("nutritionalRequirements"), 104, 281, 185, 1, 7);
  box("17. Allergies", value("allergies"), 350, 281, 232, 1, 7);
  check("functionalLimitations", limitations, [
    [33, 305],
    [33, 317],
    [33, 329],
    [33, 341],
    [148, 305],
    [148, 317],
    [148, 329],
    [148, 341],
    [220, 305],
    [220, 317],
    [220, 329],
  ]);
  check("activitiesPermitted", activities, [
    [314, 305],
    [314, 317],
    [314, 329],
    [314, 341],
    [314, 353],
    [414, 305],
    [414, 317],
    [414, 329],
    [414, 341],
    [515, 305],
    [515, 317],
    [515, 329],
    [515, 341],
  ]);
  check("mentalStatus", mentalStates, [
    [148, 366],
    [148, 378],
    [220, 366],
    [220, 378],
    [314, 366],
    [314, 378],
    [414, 366],
    [414, 378],
  ]);
  check("prognosis", prognoses, [
    [148, 389],
    [220, 389],
    [314, 389],
    [414, 389],
    [515, 389],
  ]);
  if (value("otherFunctionalLimit"))
    box("18A", "See addendum", 209, 351, 80, 1, 7);
  if (value("otherActivitiesPermit"))
    box("18B", "See addendum", 511, 353, 73, 1, 7);
  if (value("cognitiveStatus")) box("19", "See addendum", 467, 376, 110, 1, 7);
  box("21. Orders", value("cert485Orders"), 13, 415, 570, 16);
  box("22. Goals and discharge plans", value("cert485Goals"), 13, 594, 570, 5);
  await signature("nurseSignature", 14, 649, 13);
  box("23. Verbal SOC date", date(value("verbalSOCDate")), 200, 659, 198);
  box("24. Physician", value("attendingPhysician"), 13, 687, 276, 4);
  box("25. Date received", date(value("signatureReceivedDate")), 410, 659, 174);
  await signature("physicianSignature", 14, 734, 28);
  box("27. Date signed", date(value("physicianSignedDate")), 198, 753, 92);
  for (const [key, label] of Object.entries({
    otherFunctionalLimit: "18A. Functional findings",
    otherActivitiesPermit: "18B. Other activities",
    cognitiveStatus: "19. Cognitive findings",
    summary: "Clinical findings",
    caregiverNeeds: "Caregiver needs",
    carePreferences: "Patient preferences",
    dischargePlan: "22. Discharge plan",
  })) {
    if (value(key)) appendices.push({ label, text: value(key) });
  }
  if (appendices.length) {
    // Insert before the original Privacy Act statement.
    let y = 0;
    let sheet = page;
    const newSheet = () => {
      sheet = doc.insertPage(doc.getPageCount() - 1, [612, 792]);
      sheet.drawText("CMS-485  |  Plan of care addendum", {
        x: 36,
        y: 750,
        size: 14,
        font,
      });
      sheet.drawText((planNumber ?? "") + "  " + status.replaceAll("_", " "), {
        x: 36,
        y: 730,
        size: 9,
        font,
      });
      y = 704;
    };
    for (const entry of appendices) {
      if (y < 80) newSheet();
      sheet.drawText(entry.label, { x: 36, y, size: 10, font });
      y -= 15;
      for (const line of wrap(entry.text, 540, 10)) {
        if (y < 42) newSheet();
        sheet.drawText(line, { x: 36, y, size: 10, font: textFont });
        y -= 13;
      }
      y -= 10;
    }
  }
  return Buffer.from(await doc.save());
}
