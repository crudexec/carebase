import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { ClientPrimaryDiagnosisField } from "@/components/clients/client-primary-diagnosis-field";

test("shows the condition for an exact code and replaces it after a name search", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [{ code: "I10", description: "First condition" }] }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [{ code: "E11.9", description: "Second condition" }] }) });

  function Form() {
    const [data, setData] = useState({ primaryDiagnosis: "", primaryDiagnosisDescription: "" });
    return <ClientPrimaryDiagnosisField data={data} onChange={setData} />;
  }

  try {
    render(<Form />);
    const input = screen.getByLabelText("Primary Diagnosis");
    input.focus();
    fireEvent.change(input, { target: { value: "i10" } });
    expect(await screen.findByText("First condition")).toBeVisible();
    expect(input).toHaveValue("I10");

    fireEvent.change(input, { target: { value: "Second" } });
    expect(screen.queryByText("First condition")).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /E11.9 Second condition/ }));
    expect(input).toHaveValue("E11.9");
    expect(screen.getByText("Second condition")).toBeVisible();
  } finally {
    global.fetch = originalFetch;
  }
});
