/** @jest-environment node */
import { GET } from "@/app/api/medications/search/route";
import { auth } from "@/lib/auth";

jest.mock("@/lib/auth", () => ({ auth: jest.fn() }));
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

test("returns the corresponding RxNorm code for each strength when a partial name needs RxTerms", async () => {
  (auth as jest.Mock).mockResolvedValue({ user: { id: "clinician" } });
  global.fetch = jest.fn()
    .mockResolvedValueOnce(Response.json({ drugGroup: {} }))
    .mockResolvedValueOnce(Response.json([
      1, ["Example (Oral Pill)"],
      { RXCUIS: [["101", "102"]], STRENGTHS_AND_FORMS: [[" 5 mg Tab", " 10 mg Tab"]] },
      [["Example (Oral Pill)"]],
    ]));
  const response = await GET(new Request("http://localhost/api/medications/search?q=exa"));
  expect(response.status).toBe(200);
  expect((await response.json()).results).toMatchObject([
    { rxcui: "101", name: "Example (Oral Pill) 5 mg Tab", strength: "5 mg", form: "Tab" },
    { rxcui: "102", name: "Example (Oral Pill) 10 mg Tab", strength: "10 mg", form: "Tab" },
  ]);
  expect(new URL((fetch as jest.Mock).mock.calls[1][0]).searchParams.get("terms")).toBe("exa");
});

test("keeps the original eMAR results for an exact drug name", async () => {
  (auth as jest.Mock).mockResolvedValue({ user: { id: "clinician" } });
  global.fetch = jest.fn().mockResolvedValue(Response.json({ drugGroup: { conceptGroup: [{
    tty: "SCD", conceptProperties: [{ rxcui: "101", name: "Example 5 MG Oral Tablet" }],
  }] } }));
  const response = await GET(new Request("http://localhost/api/medications/search?q=example"));
  expect((await response.json()).results[0]).toMatchObject({ rxcui: "101", name: "Example 5 MG Oral Tablet" });
  expect(fetch).toHaveBeenCalledTimes(1);
});
