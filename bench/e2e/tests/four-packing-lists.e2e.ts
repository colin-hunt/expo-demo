// ../flows/four-packing-lists.yaml as an e2e test: the same steps and checks.
import { expect } from "e2e";
import { test } from "@e2e-dev/mobile";

test("four packing lists", async ({ app, screen }) => {
  await app.open();
  await expect(screen.getByText("No trips yet")).toBeVisible();
  await screen.getByRole("button", "New trip").tap();
  await screen.getByLabel("🏖️, Beach").tap();
  await screen
    .getByPlaceholder("Iceland Weekend")
    .pressSequentially("Beach Weekend");
  await screen.getByPlaceholder("Iceland Weekend").press("Enter");
  await expect(screen.getByText("Beach Weekend").first()).toBeVisible();
  await expect(screen.getByLabel("Beach towel, remove")).toBeVisible();
  await expect(screen.getByLabel("Sunscreen, remove")).toBeVisible();
  await expect(screen.getByLabel("Swimsuit, remove")).toBeVisible();
  await expect(screen.getByLabel("Lock in list (6)")).toBeVisible();
  await screen.getByRole("button", "Trips", { selected: false }).tap();
  await screen.getByRole("button", "New trip").tap();
  await screen.getByLabel("✈️, Air Travel").tap();
  await screen
    .getByPlaceholder("Iceland Weekend")
    .pressSequentially("Flight Out");
  await screen.getByPlaceholder("Iceland Weekend").press("Enter");
  await expect(screen.getByText("Flight Out").first()).toBeVisible();
  await expect(screen.getByLabel("Earplugs, remove")).toBeVisible();
  await expect(screen.getByLabel("Eye mask, remove")).toBeVisible();
  await expect(screen.getByLabel("Passport, remove")).toBeVisible();
  await expect(screen.getByLabel("Lock in list (5)")).toBeVisible();
  await screen.getByRole("button", "Trips", { selected: false }).tap();
  await screen.getByRole("button", "New trip").tap();
  await screen.getByLabel("🥶, Cold Weather").tap();
  await screen
    .getByPlaceholder("Iceland Weekend")
    .pressSequentially("Ski Week");
  await screen.getByPlaceholder("Iceland Weekend").press("Enter");
  await expect(screen.getByText("Ski Week").first()).toBeVisible();
  await expect(screen.getByLabel("Beanie, remove")).toBeVisible();
  await expect(screen.getByLabel("Ski gloves, remove")).toBeVisible();
  await expect(screen.getByLabel("Ski jacket, remove")).toBeVisible();
  await expect(screen.getByLabel("Lock in list (6)")).toBeVisible();
  await screen.getByRole("button", "Trips", { selected: false }).tap();
  await screen.getByRole("button", "New trip").tap();
  await screen.getByLabel("⛺, Camping").tap();
  await screen
    .getByPlaceholder("Iceland Weekend")
    .pressSequentially("Camping Trip");
  await screen.getByPlaceholder("Iceland Weekend").press("Enter");
  await expect(screen.getByText("Camping Trip").first()).toBeVisible();
  await expect(screen.getByLabel("Bug spray, remove")).toBeVisible();
  await expect(screen.getByLabel("Camp stove, remove")).toBeVisible();
  await expect(screen.getByLabel("First aid kit, remove")).toBeVisible();
  await expect(screen.getByLabel("Headlamp, remove")).toBeVisible();
});
