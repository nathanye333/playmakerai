import { chromium, expect, test, type Page } from "@playwright/test";

async function startPlay(page: Page, touch = false) {
  await page.goto("/");
  const create = page.getByRole("button", { name: "New play" });
  if (touch) await create.tap();
  else await create.click();
  await expect(page.getByTestId("player-Q")).toBeVisible();
}

async function saveLibraryEntry(page: Page, button: string, name: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function fieldPosition(page: Page, x: number, y: number) {
  return page.getByTestId("field").locator(":scope > g").evaluate((world, point) => {
    const result = new DOMPoint(point.x, -point.y).matrixTransform((world as SVGGElement).getScreenCTM()!);
    return { x: result.x, y: result.y };
  }, { x, y });
}

async function clickField(page: Page, x: number, y: number) {
  const point = await fieldPosition(page, x, y);
  await page.mouse.click(point.x, point.y);
}

test("draws, edits and reuses a route and formation after a browser restart", async ({ baseURL }, info) => {
  const profile = info.outputPath("profile");
  const launch = { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL };
  const context = await chromium.launchPersistentContext(profile, launch);
  let url = "";
  let originalPath: string | null = null;
  try {
    const [page] = context.pages();
    await startPlay(page);
    const title = page.getByRole("textbox", { name: "Play name" });
    await title.fill("Trips flood");
    await title.press("Enter");
    await page.getByRole("button", { name: "Trips Three receivers to the right" }).click();
    await page.getByTestId("player-X").click();
    await page.getByRole("button", { name: "Point route" }).click();
    await clickField(page, 5, 6);
    await clickField(page, 14, 12);
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Convert to curve" }).click();
    const route = page.getByTestId("route-X");
    await expect(route).toHaveAttribute("d", / C /);
    originalPath = await route.getAttribute("d");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(route).not.toHaveAttribute("d", / C /);
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(route).toHaveAttribute("d", originalPath!);
    await saveLibraryEntry(page, "Save route", "Flood stem");
    await page.getByRole("button", { name: "Formations", exact: true }).click();
    await saveLibraryEntry(page, "Save formation", "Trips wide");
    await page.getByRole("button", { name: "Back to saved plays" }).click();
    await page.getByRole("button", { name: /^Trips flood/ }).click();
    await expect(route).toHaveAttribute("d", originalPath!);
    url = page.url();
  } finally {
    await context.close();
  }

  const reopened = await chromium.launchPersistentContext(profile, launch);
  try {
    const [page] = reopened.pages();
    await page.goto(url);
    await expect(page.getByTestId("route-X")).toHaveAttribute("d", originalPath!);
    await expect(page.getByRole("button", { name: "Trips wide", exact: true })).toBeVisible();
    await page.getByTestId("player-Z").click();
    await page.getByRole("button", { name: "Routes", exact: true }).click();
    await page.getByRole("checkbox", { name: "Mirror on apply" }).check();
    await page.getByRole("button", { name: "Flood stem", exact: true }).click();
    await expect(page.getByTestId("route-Z")).toHaveAttribute("d", / C /);
    await expect(page.getByTestId("route-X")).toHaveAttribute("d", originalPath!);
  } finally {
    await reopened.close();
  }
});

test("detects a stale tab and saves its draft as a separate play", async ({ page, context }) => {
  await startPlay(page);
  const stale = await context.newPage();
  await stale.goto(page.url());
  await expect(stale.getByTestId("player-Q")).toBeVisible();
  const title = page.getByRole("textbox", { name: "Play name" });
  await title.fill("Updated play");
  await title.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const staleTitle = stale.getByRole("textbox", { name: "Play name" });
  await staleTitle.fill("Stale draft");
  await staleTitle.press("Enter");
  await expect(stale.getByText("Another tab saved a newer version of this play.", { exact: true })).toBeVisible();
  await stale.getByRole("button", { name: "Save as copy" }).click();
  await expect(staleTitle).toHaveValue("Stale draft (copy)");
  await page.reload();
  await expect(title).toHaveValue("Updated play");
});

test("keeps a draft after a storage failure and can retry the save", async ({ page }) => {
  await startPlay(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "plays" && document.body.dataset.blockSaves === "yes") {
        throw new DOMException("Test storage failure", "QuotaExceededError");
      }
      return put.call(this, value, key);
    };
    document.body.dataset.blockSaves = "yes";
  });
  const title = page.getByRole("textbox", { name: "Play name" });
  await title.fill("Recovered draft");
  await title.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await expect(title).toHaveValue("Recovered draft");
  await page.evaluate(() => { delete document.body.dataset.blockSaves; });
  await page.getByRole("button", { name: "Retry save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(title).toHaveValue("Recovered draft");
});

test("supports touch dragging, freehand drawing, and pointer cancellation in the mobile editor", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    await startPlay(page, true);
    const cdp = await context.newCDPSession(page);
    const player = page.getByTestId("player-X");
    const start = await fieldPosition(page, 5, 0);
    const end = await fieldPosition(page, 10, 5);
    const point = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", position?: { x: number; y: number }) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: position ? [position] : [] });
    async function moveFinger(from: { x: number; y: number }, to: { x: number; y: number }) {
      for (let frame = 1; frame <= 6; frame += 1) {
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
        await point("touchMove", { x: from.x + (to.x - from.x) * frame / 6, y: from.y + (to.y - from.y) * frame / 6 });
      }
    }
    await point("touchStart", start);
    await moveFinger(start, end);
    await point("touchEnd");
    await expect(player).not.toHaveAttribute("transform", "translate(5 0)");
    await expect(page.getByRole("status")).toHaveText("Saved");
    const moved = await player.getAttribute("transform");
    const freehand = page.getByRole("button", { name: "Freehand route" });
    await freehand.tap();
    await expect(freehand).toHaveAttribute("aria-pressed", "true");
    await point("touchStart", end);
    let previous = end;
    for (const [x, y] of [[10, 8], [10, 11], [13, 14], [18, 16]]) {
      const next = await fieldPosition(page, x, y);
      await moveFinger(previous, next);
      previous = next;
    }
    await point("touchEnd");
    await expect(page.getByTestId("route-X")).toHaveAttribute("d", / C /);
    await expect(page.getByRole("status")).toHaveText("Saved");
    await page.getByRole("button", { name: "Open inspector" }).tap();
    const x = Number(await page.getByRole("spinbutton", { name: "X position" }).inputValue());
    const y = Number(await page.getByRole("spinbutton", { name: "Y position" }).inputValue());
    expect(x).toBeCloseTo(10, 1);
    expect(y).toBeCloseTo(5, 1);
    await page.getByRole("button", { name: "Close inspector" }).tap();
    const drawn = await page.getByTestId("route-X").getAttribute("d");
    await point("touchStart", end);
    await point("touchMove", start);
    await point("touchCancel");
    await expect(player).toHaveAttribute("transform", moved!);
    await expect(page.getByTestId("route-X")).toHaveAttribute("d", drawn!);
  } finally {
    await context.close();
  }
});

test("snaps a mouse drag, mirrors its route, and previews a formation that drops an assignment", async ({ page }) => {
  await startPlay(page);
  await page.getByTestId("player-Z").click();
  await page.getByRole("button", { name: "Delete player", exact: true }).click();
  await saveLibraryEntry(page, "Save formation", "Six for practice");
  await page.getByRole("button", { name: "Balanced Even spacing across the field" }).click();
  const player = page.getByTestId("player-Z");
  await player.click();
  await page.keyboard.press("ArrowLeft");
  await expect(player).toHaveAttribute("transform", "translate(34.75 0)");
  await page.keyboard.press("Control+z");
  await expect(player).toHaveAttribute("transform", "translate(35 0)");
  await page.getByRole("button", { name: "Routes", exact: true }).click();
  await page.getByRole("button", { name: "Slant", exact: true }).click();
  await page.getByRole("combobox", { name: "Grid snapping" }).selectOption("0.5");
  const start = await fieldPosition(page, 35, 0);
  const end = await fieldPosition(page, 32.4, 3.8);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
  await expect(player).toHaveAttribute("transform", "translate(32.5 -4)");
  const route = page.getByTestId("route-Z");
  await expect(route).toHaveAttribute("d", "M 32.5 -4 L 32.5 -7 L 39.5 -14");
  const mirror = page.getByRole("button", { name: "Mirror play" });
  await mirror.click();
  await expect(route).toHaveAttribute("d", "M 7.5 -4 L 7.5 -7 L 0.5 -14");
  await mirror.click();
  await expect(route).toHaveAttribute("d", "M 32.5 -4 L 32.5 -7 L 39.5 -14");
  await page.getByRole("button", { name: "Formations", exact: true }).click();
  await page.getByRole("button", { name: "Six for practice", exact: true }).click();
  const confirmation = page.getByRole("dialog");
  await expect(confirmation).toContainText("Z (with route)");
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(route).toBeVisible();
  await page.getByRole("button", { name: "Six for practice", exact: true }).click();
  await confirmation.getByRole("button", { name: "Apply formation" }).click();
  await expect(route).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(route).toHaveAttribute("d", "M 32.5 -4 L 32.5 -7 L 39.5 -14");
});

test("pans with the right mouse button without moving the selected player or adding route points", async ({ page }) => {
  await startPlay(page);
  const player = page.getByTestId("player-X");
  await player.click();
  await page.getByRole("button", { name: "Point route" }).click();
  const field = page.getByTestId("field");
  const world = page.getByTestId("field-world");
  const original = await world.getAttribute("transform");
  const start = await fieldPosition(page, 5, 0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(start.x + 48, start.y - 36, { steps: 4 });
  await page.mouse.up({ button: "right" });
  await expect(world).not.toHaveAttribute("transform", original!);
  expect(await field.evaluate((svg) => svg.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))).toBe(false);
  const panned = await world.getAttribute("transform");
  await page.mouse.move(start.x + 62, start.y - 42);
  await expect(world).toHaveAttribute("transform", panned!);
  await expect(player).toHaveAttribute("transform", "translate(5 0)");
  await expect(player).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Done" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
});

test("edits the field and starting line, then keeps the geometry after undo, redo, and reload", async ({ page }) => {
  await startPlay(page);
  const field = page.getByTestId("field");
  await expect(page.getByText("40 × 40 yd")).toBeVisible();
  await expect(field.getByText("40", { exact: true })).toHaveCount(2);
  await expect(field.getByText("END ZONE", { exact: true })).toHaveCount(0);
  const settings = page.getByRole("button", { name: "Field settings" });
  const dialog = page.getByRole("dialog");
  const width = dialog.getByRole("spinbutton", { name: "Field width (yd)" });
  const start = dialog.getByRole("spinbutton", { name: "Start yard line" });
  const scrimmage = dialog.getByRole("spinbutton", { name: "Line of scrimmage (yard line)" });
  await settings.click();
  await expect(start).toHaveValue("40");
  await expect(scrimmage).toHaveValue("25");
  await expect(dialog.getByRole("spinbutton", { name: "End zone depth (yd)" })).toHaveValue("0");
  await width.fill("30");
  await start.fill("45");
  await scrimmage.fill("46");
  await dialog.getByRole("spinbutton", { name: "End zone depth (yd)" }).fill("8");
  const apply = dialog.getByRole("button", { name: "Apply field settings" });
  await apply.click();
  await expect(dialog.getByRole("alert")).toContainText("between the goal line (0) and the start yard line");
  await scrimmage.fill("20");
  await apply.click();
  await expect(page.getByText("30 × 53 yd")).toBeVisible();
  await expect(field.getByText("45", { exact: true })).toHaveCount(2);
  await expect(page.getByTestId("player-Z")).toHaveAttribute("transform", "translate(30 0)");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByTestId("player-Z")).toHaveAttribute("transform", "translate(35 0)");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await settings.click();
  await expect(width).toHaveValue("30");
  await expect(start).toHaveValue("45");
  await expect(scrimmage).toHaveValue("20");
});

test("opens, renames, and deletes saved plays from their action menu", async ({ page }) => {
  await startPlay(page);
  const playUrl = page.url();
  const title = page.getByRole("textbox", { name: "Play name" });
  await title.fill("Quick out");
  await title.press("Enter");
  await page.getByRole("button", { name: "Back to saved plays" }).click();

  const row = page.getByRole("button", { name: /^Quick out/ });
  const menu = page.getByRole("menu");
  await row.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(playUrl);
  await expect(title).toHaveValue("Quick out");
  await page.getByRole("button", { name: "Back to saved plays" }).click();

  await row.focus();
  await row.press("Shift+F10");
  await expect(menu.getByRole("menuitem", { name: "Edit", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Name" }).fill("Quick out left");
  await dialog.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  const renamed = page.getByRole("button", { name: /^Quick out left/ });
  await expect(renamed).toBeVisible();
  await page.getByRole("button", { name: "Actions for Quick out left" }).click();
  await menu.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(renamed).toBeVisible();
  await renamed.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No saved plays yet.")).toBeVisible();
  await page.goto(playUrl);
  await expect(page.getByRole("heading", { name: "Play unavailable" })).toBeVisible();
});

test("edits and renames a starter formation and persists deletion of starter and custom entries", async ({ page }) => {
  await startPlay(page);
  const library = page.getByRole("complementary", { name: "Library" });
  const menu = page.getByRole("menu");
  const dialog = page.getByRole("dialog");
  await library.getByRole("button", { name: /^Balanced/ }).click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const player = page.getByTestId("player-X");
  await expect(page.getByRole("textbox", { name: "Formation name" })).toHaveValue("Balanced");
  await expect(page.getByRole("button", { name: "Point route" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Description" }).fill("Wider X split");
  await page.getByRole("combobox", { name: "Grid snapping" }).selectOption("0.5");
  const start = await fieldPosition(page, 5, 0);
  const end = await fieldPosition(page, 8.5, 0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
  await expect(player).toHaveAttribute("transform", "translate(8.5 0)");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(player).toHaveAttribute("transform", "translate(5 0)");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await page.getByRole("button", { name: "Save formation", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Play name" })).toBeVisible();
  await expect(player).toHaveAttribute("transform", "translate(5 0)");
  await expect(library.getByRole("button", { name: "Balanced Wider X split" })).toBeVisible();
  await library.getByRole("button", { name: "Actions for Balanced", exact: true }).click();
  await menu.getByRole("menuitem", { name: "Rename", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Name" }).fill("Balanced wide");
  await dialog.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  const renamed = library.getByRole("button", { name: "Balanced wide Wider X split" });
  await renamed.click();
  await expect(player).toHaveAttribute("transform", "translate(8.5 0)");

  await saveLibraryEntry(page, "Save formation", "Scout look");
  for (const name of ["Scout look", "Balanced wide"]) {
    await library.getByRole("button", { name: "Actions for " + name, exact: true }).click();
    await menu.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(library.getByRole("button", { name: /^Doubles/ })).toBeVisible();
  await expect(library.getByRole("button", { name: /^Balanced/ })).toHaveCount(0);
  await expect(library.getByRole("button", { name: "Scout look", exact: true })).toHaveCount(0);
  await expect(player).toHaveAttribute("transform", "translate(8.5 0)");
});

test("replaces an existing formation with the current lineup without saving its routes", async ({ page }) => {
  await startPlay(page);
  await saveLibraryEntry(page, "Save formation", "Practice look");
  await page.getByTestId("player-X").click();
  const x = page.getByRole("spinbutton", { name: "X position" });
  await x.fill("9");
  await x.press("Enter");
  await page.getByRole("button", { name: "Routes", exact: true }).click();
  await page.getByRole("button", { name: "Slant", exact: true }).click();
  await page.getByRole("button", { name: "Formations", exact: true }).click();
  await page.getByRole("button", { name: "Save formation", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Save to" }).selectOption({ label: "Practice look" });
  await dialog.getByRole("button", { name: "Replace formation" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("route-X")).toBeVisible();
  await expect(page.getByRole("button", { name: "Practice look", exact: true })).toHaveCount(1);

  await page.getByRole("button", { name: "Back to saved plays" }).click();
  await page.getByRole("button", { name: "New play" }).click();
  await page.getByTestId("player-X").click();
  await page.getByRole("button", { name: "Delete player", exact: true }).click();
  const savedFormation = page.getByRole("button", { name: "Practice look", exact: true });
  await savedFormation.click();
  await expect(page.getByTestId("player-X")).toHaveAttribute("transform", "translate(9 0)");
  await expect(page.getByTestId("route-X")).toHaveCount(0);

  await savedFormation.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await page.getByTestId("player-X").click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("player-X")).toHaveAttribute("transform", "translate(9.25 0)");
  await page.getByRole("button", { name: "Cancel formation edit" }).click();
  await savedFormation.click();
  await expect(page.getByTestId("player-X")).toHaveAttribute("transform", "translate(9 0)");
});
