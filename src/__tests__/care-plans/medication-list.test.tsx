import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CarePlanRenderer } from "@/components/care-plans/care-plan-renderer";
import { readMedicationList } from "@/lib/medications/medication-list";

const originalNotes = "Medication reconciliation in progress.\nFamily will bring the list.";
const product = { rxcui: "101", name: "Example product 5 mg", route: "OTHER" };
const template = {
  id: "cms-485", name: "CMS-485", description: null, version: 1,
  sections: [{
    id: "clinical", title: "Medications", description: null, order: 1,
    fields: [{ id: "medications", label: "10. Medications", type: "TEXT_LONG" as const,
      required: false, config: null, order: 1 }],
  }],
};

test("a saved Box 10 supports multiple medications, separate instructions and legacy notes", async () => {
  const originalFetch = global.fetch;
  const secondProduct = { ...product, rxcui: "102", name: "Second product" };
  global.fetch = jest.fn().mockImplementation(async (url: string) => ({
    ok: true, json: async () => ({ results: [url.includes("q=sec") ? secondProduct : product] }),
  }));
  Element.prototype.scrollTo = jest.fn();
  let saved = originalNotes;
  function Plan({ readOnly = false }: { readOnly?: boolean }) {
    const [value, setValue] = useState(saved);
    return <CarePlanRenderer template={template} formData={{ medications: value }} isReadOnly={readOnly}
      onFieldChange={(_, next) => { saved = String(next); setValue(saved); }} />;
  }
  try {
    const view = render(<Plan />);
    const user = userEvent.setup();
    const lookup = screen.getByRole("combobox", { name: "Search medications" });
    lookup.focus();
    fireEvent.change(lookup, { target: { value: "exa" } });
    await screen.findByRole("option", { name: /Example product/ });
    fireEvent.keyDown(lookup, { key: "ArrowDown" });
    fireEvent.keyDown(lookup, { key: "Enter" });
    await user.keyboard("sec");
    await user.click(await screen.findByRole("option", { name: /Second product/ }));
    expect(lookup).toHaveFocus();
    expect(lookup).toHaveValue("");
    const first = within(screen.getByRole("group", { name: "Medication 1" }));
    expect(first.getByLabelText("Dose")).toHaveValue("");
    expect(first.getByLabelText("Route")).toHaveValue("");
    const details = { Dose: "Recorded dose", Frequency: "Recorded schedule", Route: "Recorded route", Changes: "Updated today" };
    for (const [label, value] of Object.entries(details)) {
      fireEvent.change(first.getByLabelText(label), { target: { value } });
    }

    await user.keyboard("Manual entry");
    await user.click(screen.getByRole("button", { name: "Add typed name" }));
    expect(lookup).toHaveFocus();
    expect(within(screen.getByRole("group", { name: "Medication 3" })).getByLabelText("Medication")).toHaveValue("Manual entry");
    await user.click(screen.getByRole("button", { name: "Remove medication 3" }));
    const second = within(screen.getByRole("group", { name: "Medication 2" }));
    fireEvent.change(second.getByLabelText("Changes"), { target: { value: "Held for review" } });
    expect(readMedicationList(saved)).toEqual({
      entries: [
        { name: product.name, dose: details.Dose, frequency: details.Frequency, route: details.Route, changes: details.Changes },
        { name: "Second product", dose: "", frequency: "", route: "", changes: "Held for review" },
      ], notes: originalNotes,
    });

    view.unmount();
    const reopened = render(<Plan />);
    expect(screen.getByLabelText("Medication notes")).toHaveValue(originalNotes);
    expect(screen.getAllByLabelText("Changes")[1]).toHaveValue("Held for review");
    fireEvent.click(screen.getByRole("button", { name: "Remove medication 1" }));
    expect(readMedicationList(saved).entries.map(entry => entry.name)).toEqual(["Second product"]);
    reopened.rerender(<Plan readOnly />);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText(/Second product · Changes: Held for review/)).toBeVisible();
  } finally {
    global.fetch = originalFetch;
  }
});
