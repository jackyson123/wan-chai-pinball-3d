import { expect, test } from "@playwright/test";
import { boot, collectErrors, startGame } from "./helpers";

/*
 * 120s stability: real frames keep rendering while the ball is played, and the
 * simulation is advanced deterministically between samples. Catches white
 * screens, NaN physics, runaway ball counts, renderer loss and heap growth.
 */
test("120s stability run: no page errors, no leak, no white screen", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await boot(page);
  await startGame(page);

  const initial = await page.evaluate(() => ({
    heap: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0,
    geometries: window.__pinball!.sceneStats().geometries,
    textures: window.__pinball!.sceneStats().textures,
  }));

  const samples: Array<{ t: number; calls: number; score: number; balls: number }> = [];
  let autoLaunch = 0;

  for (let second = 0; second < 120; second += 1) {
    if (second % 4 === 0) await page.keyboard.down("ArrowLeft");
    if (second % 4 === 1) {
      await page.keyboard.up("ArrowLeft");
      await page.keyboard.down("ArrowRight");
    }
    if (second % 4 === 2) await page.keyboard.up("ArrowRight");
    if (second % 4 === 3) {
      await page.keyboard.down(" ");
      await page.waitForTimeout(120);
      await page.keyboard.up(" ");
    }

    await page.waitForTimeout(920);

    if (second % 10 === 0) {
      const sample = await page.evaluate(() => {
        const g = window.__pinball!;
        const s = g.getState();
        // serve the next ball if it is waiting at the plunger
        const b = s.balls.find((x) => x.active);
        const atPlunger = b ? b.z > 9 && Math.abs(b.speed) < 1.5 : false;
        if (atPlunger) {
          g.setPlunger(true);
          g.advance(0.6);
          g.setPlunger(false);
        }
        g.advance(2);
        const after = g.getState();
        return {
          calls: after.diagnostics.calls,
          score: after.score,
          balls: after.balls.filter((x) => x.active).length,
          phase: after.phase,
        };
      });
      samples.push({ t: second, ...sample });
      if (sample.phase === "over") {
        await page.getByTestId("restart-button").click().catch(() => undefined);
        autoLaunch += 1;
      }
    }
  }

  const final = await page.evaluate(() => {
    const g = window.__pinball!;
    return {
      heap: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0,
      geometries: g.sceneStats().geometries,
      textures: g.sceneStats().textures,
      calls: g.sceneStats().calls,
      state: g.getState(),
    };
  });

  const shot = await page.screenshot({ timeout: 120_000, animations: "disabled" });
  expect(shot.byteLength).toBeGreaterThan(40_000);

  expect(errors).toEqual([]);
  expect(final.calls).toBeGreaterThan(20);
  expect(final.state.balls.filter((b) => b.active).length).toBeLessThanOrEqual(3);
  expect(final.geometries - initial.geometries).toBeLessThan(60);
  expect(final.textures - initial.textures).toBeLessThan(20);
  if (initial.heap > 0) {
    const growthMb = (final.heap - initial.heap) / (1024 * 1024);
    expect(growthMb).toBeLessThan(80);
  }
  // every sampled frame kept drawing something
  expect(samples.every((s) => s.calls > 10)).toBe(true);
  test.info().annotations.push({ type: "samples", description: JSON.stringify(samples.slice(-6)) });
  test.info().annotations.push({ type: "auto-restarts", description: String(autoLaunch) });
});
