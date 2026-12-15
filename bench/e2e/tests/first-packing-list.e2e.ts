// tasks/main.yaml ("Make a first packing list"), the same steps and checks as
// ../flows/first-packing-list.yaml. The harness reinstalls the app before
// each run, so app.open() starts fresh.
import { expect } from "e2e";
import { test } from "@e2e-dev/mobile";

test("first packing list", async ({ app, screen }) => {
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
});
