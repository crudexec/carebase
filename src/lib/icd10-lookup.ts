// The NIH Clinical Tables response includes display rows in the requested field order.
export async function searchIcd10(terms: string, limit: number) {
  const url = new URL("https://clinicaltables.nlm.nih.gov/api/icd10cm/v3/search");
  url.searchParams.set("terms", terms.trim());
  url.searchParams.set("maxList", String(limit));
  url.searchParams.set("sf", "code,name");
  url.searchParams.set("df", "code,name");
  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`ICD-10 lookup returned ${response.status}`);
  const [total, , , rows]: [number, string[], unknown, [string, string][]] = await response.json();
  return { total, results: rows.map(([code, description]) => ({ code, description })) };
}
