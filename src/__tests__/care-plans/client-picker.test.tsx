import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import CarePlansPage from "@/app/(dashboard)/care-plans/page";

test("includes prospects and onboarding clients and searches all eligible statuses by name", async () => {
  const previousFetch = global.fetch;
  const queries: URLSearchParams[] = [];
  global.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const path = new URL(String(url), "http://localhost");
    if (path.pathname === "/api/care-plans") {
      return { ok: true, json: async () => ({ carePlans: [], total: 0 }) } as Response;
    }
    queries.push(path.searchParams);
    const clients = [
      { id: "new", firstName: "New", lastName: "Client", status: "PROSPECT" },
      { id: "onboarding", firstName: "Starting", lastName: "Care", status: "ONBOARDING" },
      { id: "active", firstName: "Active", lastName: "Client", status: "ACTIVE" },
      { id: "inactive", firstName: "Inactive", lastName: "Client", status: "INACTIVE" },
    ].filter(c => path.searchParams.getAll("status").includes(c.status));
    return { ok: true, json: async () => ({ clients, pagination: { totalPages: 1 } }) } as Response;
  });
  try {
    render(<CarePlansPage />);
    fireEvent.click(await screen.findByRole("button", { name: "New Care Plan" }));
    expect(await screen.findByRole("button", { name: /New Client Prospect/ })).toBeVisible();
    expect(screen.getByRole("button", { name: /Starting Care Onboarding/ })).toBeVisible();
    expect(screen.getByRole("button", { name: /Active Client Active/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Inactive Client/ })).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Search clients by name..."), { target: { value: "New Client" } });
    await waitFor(() => expect(queries.at(-1)?.get("search")).toBe("New Client"));
    expect(queries.at(-1)?.getAll("status")).toEqual(["PROSPECT", "ONBOARDING", "ACTIVE"]);
  } finally { global.fetch = previousFetch; }
});
