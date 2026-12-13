import { expect, test } from "@playwright/test";
import { boot, collectErrors, startGame } from "./helpers";

/**
 * Regressions for `球卡住 · 自動拍機` looping for ever (Jacky, 2026-12-13).
 *
 * A ball that came down the right wall fell into the sealed apron beside the
 * flippers (no guide rail on that side), the drain check never saw it, and the
 * old ball search just nudged the table every 1.6 s without end. These tests
 * drive the real engine: the ball must come back into play within a couple of
 * seconds, and the search must never loop without rescuing it.
 */

const APRON = { x: 3.5, z: 9.6 };

async function placeBall(page: import("@playwright/test").Page, x: number, z: number): Promise<void> {
  await page.evaluate(
    ([px, pz]) => {
      window.__pinball!.placeBall(px, pz);
      window.__pinball!.advance(0.2);
    },
    [x, z],
  );
}

async function ballState(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const s = window.__pinball!.getState();
    return {
      phase: s.phase,
      ball: s.balls[0],
      search: s.ballSearch[0],
      active: s.balls.filter((b) => b.active).length,
    };
  });
}

const inApron = (x: number, z: number): boolean => Math.abs(x) > 2.72 && z > 7.45 && z < 11.4;

test("ball search lifts a ball out of the sealed apron instead of looping", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  await boot(page);
  await startGame(page);

  await placeBall(page, APRON.x, APRON.z);
  const placed = await ballState(page);
  expect(inApron(placed.ball.x, placed.ball.z)).toBe(true);

  // half a second of being parked in the pocket is enough for the rescue
  await page.evaluate(() => window.__pinball!.advance(1.2));
  const rescued = await ballState(page);
  expect(rescued.search.rescues).toBeGreaterThanOrEqual(1);
  expect(inApron(rescued.ball.x, rescued.ball.z)).toBe(false);

  // and it keeps playing: the ball is back on the bed and rolls away
  const before = rescued.ball;
  await page.evaluate(() => window.__pinball!.advance(1.5));
  const after = await ballState(page);
  expect(after.phase).toBe("playing");
  const moved = Math.hypot(after.ball.x - before.x, after.ball.z - before.z);
  expect(Math.max(moved, after.ball.speed)).toBeGreaterThan(0.5);

  expect(errors).toEqual([]);
});

test("a ball pinned in the open field gets two nudges, then a rescue", async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  await startGame(page);

  // right behind the middle neon target: gravity holds it against the target
  await placeBall(page, 0, -4.9);
  await page.evaluate(() => window.__pinball!.advance(6));
  const state = await ballState(page);

  expect(state.search.nudges).toBeLessThanOrEqual(2);
  expect(state.search.rescues).toBeGreaterThanOrEqual(1);
  // it is no longer parked behind the target bank
  expect(state.ball.z).toBeGreaterThan(-4.4);
  expect(state.phase).toBe("playing");
});

test("20 seconds in the apron: rescued, never left there", async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  await startGame(page);

  await placeBall(page, APRON.x, APRON.z);
  const samples: Array<{ t: number; x: number; z: number; rescues: number }> = [];
  for (let i = 0; i < 20; i += 1) {
    const s = await page.evaluate(() => {
      window.__pinball!.advance(1);
      const st = window.__pinball!.getState();
      return { x: st.balls[0].x, z: st.balls[0].z, rescues: st.ballSearch[0].rescues, active: st.balls[0].active };
    });
    samples.push({ t: i + 1, ...s });
    if (!s.active) break;
  }
  const parked = samples.filter((s) => inApron(s.x, s.z));
  // at most one sample: it can be dropped in, then the search takes it away
  expect(parked.length).toBeLessThanOrEqual(1);
  expect(samples[samples.length - 1].rescues).toBeGreaterThanOrEqual(1);
  expect(samples[samples.length - 1].rescues).toBeLessThan(20);
});

test("mobile HUD keeps the score and jackpot numbers inside their pills", async ({ page, viewport }) => {
  test.skip(!viewport || viewport.width > 620, "mobile layout only");
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    window.localStorage.setItem("wan-chai-pinball-3d:high-score:v1", "3483595");
  });
  await boot(page);
  await startGame(page);

  const boxes = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const stats = [...document.querySelectorAll(".hud-right .stat")].map((el) => {
      const panel = el.getBoundingClientRect();
      const value = el.querySelector(".value-num")?.getBoundingClientRect();
      return {
        label: (el.textContent ?? "").trim(),
        panelRight: panel.right,
        valueRight: value ? value.right : null,
        valueLeft: value ? value.left : null,
      };
    });
    return { vw, scrollWidth: document.documentElement.scrollWidth, stats };
  });

  expect(boxes.scrollWidth).toBeLessThanOrEqual(boxes.vw);
  for (const stat of boxes.stats) {
    if (stat.valueRight === null) continue;
    expect(stat.valueRight, `${stat.label} overflows its pill`).toBeLessThanOrEqual(stat.panelRight - 1);
    expect(stat.valueLeft, `${stat.label} starts outside its pill`).toBeGreaterThanOrEqual(0);
  }
  // the long high score from the screenshot must be fully readable
  await expect(page.locator(".hud-right").getByText("3,483,595")).toBeVisible();
});
