// Atrium — browser smoke test. Safe to run against any build: it signs in to
// nothing and writes nothing. Checks that the public pages render without
// errors, that the app's pages are closed to signed-out visitors, that a
// missing page shows the 404, and that the home page fits a phone screen.
//
//   npm run build && npm start            (or any running build)
//   BASE_URL=http://localhost:3000 npm run test:smoke
//
// Uses the installed Chrome/Edge (no browser download). The fuller sign-in
// flows live in scripts/e2e*.mjs and need a seeded test deployment.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const CHROME = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean).find((p) => { try { return fs.existsSync(p); } catch { return false; } });

const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : {});
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? ` — ${detail}` : ""}`);
};

async function open(path, { width = 1280 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon|net::ERR/i.test(m.text())) errors.push(m.text()); });
  const res = await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 45000 });
  return { ctx, page, res, errors };
}

try {
  // 1. Public pages render with their heading and no script errors.
  const pages = [
    ["/", /Run your whole school/i],
    ["/features", /./],
    ["/features/attendance", /./],
    ["/features/academics", /./],
    ["/pricing", /Plans that fit your school/i],
    ["/faq", /Questions schools ask/i],
    ["/get-started", /./],
    ["/login", /Welcome back/i],
  ];
  for (const [path, heading] of pages) {
    const { ctx, page, res, errors } = await open(path);
    const h1 = (await page.locator("h1").first().textContent().catch(() => "")) ?? "";
    check(`${path} loads (200, has heading, no errors)`, res?.status() === 200 && heading.test(h1) && errors.length === 0, `status ${res?.status()} h1 "${h1.trim()}" errors ${errors.slice(0, 2).join(" | ")}`);
    await ctx.close();
  }

  // 2. Pricing: three plans, no rupee figures (prices are quoted, not listed).
  {
    const { ctx, page } = await open("/pricing");
    const text = await page.locator("main").innerText();
    check("Pricing shows Starter, Standard and Complete", /Starter/.test(text) && /Standard/.test(text) && /Complete/.test(text));
    check("Pricing lists no rupee amounts", !/₹\s?\d/.test(text));
    await ctx.close();
  }

  // 3. The app's pages are closed to signed-out visitors (server-side redirect).
  for (const path of ["/admin/dashboard", "/admin/academics", "/teacher/dashboard", "/student/dashboard", "/account"]) {
    const { ctx, page } = await open(path);
    const url = new URL(page.url());
    check(`${path} redirects to sign-in when signed out`, url.pathname === "/login" && url.searchParams.get("next") === path, page.url());
    await ctx.close();
  }

  // 4. A missing page shows the 404.
  {
    const { ctx, res } = await open("/this-page-does-not-exist");
    check("Unknown page answers 404", res?.status() === 404, String(res?.status()));
    await ctx.close();
  }

  // 5. Phone width: the home page does not scroll sideways.
  {
    const { ctx, page } = await open("/", { width: 375 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check("Home page fits a 375px phone screen", overflow <= 1, `${overflow}px wider than the screen`);
    await ctx.close();
  }
} finally {
  await browser.close();
}

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
