import { chromium, Browser, BrowserContext } from "playwright";
import type { SessionCookie } from "./session-store.js";
import { saveDmsAuth, DmsAuth } from "./dms.js";

const KYLIN_BASE = "https://kylin.xsyxsc.com";
const LOGIN_TIMEOUT = 120_000; // 2 minutes for user to scan QR

export interface LoginResult {
  success: boolean;
  cookies?: SessionCookie[];
  error?: string;
}

/**
 * Extract Kylin OAuth JWT from sessionStorage after login.
 * The token is stored under kylin.{clientId}.token.pro after the OAuth flow.
 */
async function extractKylinToken(page: any): Promise<DmsAuth | null> {
  const tokenData = await page.evaluate(() => {
    // Find any kylin.*.token.pro key in sessionStorage
    let tokenRaw: string | null = null;
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith("kylin.") && key.endsWith(".token.pro")) {
        tokenRaw = window.sessionStorage.getItem(key);
        if (tokenRaw) break;
      }
    }
    const vuexRaw = window.sessionStorage.getItem("vuex");
    let vuex: any = null;
    if (vuexRaw) {
      try { vuex = JSON.parse(vuexRaw); } catch {}
    }
    return { tokenRaw, vuexToken: vuex?.app?.token, vuexDevice: vuex?.app?.deviceInfo };
  });

  if (!tokenData.tokenRaw) return null;

  const deviceInfo = tokenData.vuexDevice || {};
  const parsed = JSON.parse(tokenData.tokenRaw);
  return {
    authorization: "Bearer " + (parsed.access_token || parsed.token || parsed.jwt),
    dmsAuthToken: tokenData.vuexToken || "kylin-sso",
    kylinextendattrs:
      typeof deviceInfo === "string" ? deviceInfo : JSON.stringify(deviceInfo),
    userAgent:
      deviceInfo.ua || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    loginTime: Math.floor(Date.now() / 1000),
    expiryTime: Math.floor(Date.now() / 1000) + 82800, // 23 hours
  };
}

/**
 * Open browser, navigate to Kylin SSO, wait for user to scan QR code,
 * capture auth cookies and extract Kylin JWT for downstream service use.
 */
export async function performLogin(): Promise<LoginResult> {
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({ headless: false });
    const context: BrowserContext = await browser.newContext();
    const page = await context.newPage();

    // Navigate to Kylin — will redirect to SSO login page with QR code
    await page.goto(KYLIN_BASE, { waitUntil: "domcontentloaded", timeout: 15000 });

    // Wait for redirect to login page to fully render
    await page.waitForTimeout(3000);

    const currentUrl = page.url();
    console.error(`[kylin-mcp] Page URL: ${currentUrl}`);

    if (!currentUrl.includes("oauth")) {
      // Already logged in — no login page appeared
      console.error("[kylin-mcp] Already authenticated, capturing cookies");
      const cookies = await captureCookies(context);
      // Extract JWT from current page
      const dmsAuth = await extractKylinToken(page);
      if (dmsAuth) {
        saveDmsAuth(dmsAuth);
        console.error(`[kylin-mcp] Kylin JWT cached for downstream services`);
      }
      await browser.close();
      return { success: true, cookies };
    }

    // On login page, wait for user to scan QR.
    console.error("[kylin-mcp] Waiting for QR scan...");
    try {
      await page.waitForNavigation({
        waitUntil: "domcontentloaded",
        timeout: LOGIN_TIMEOUT,
      });
      console.error("[kylin-mcp] Navigation detected after QR scan");
    } catch {
      await browser.close();
      return { success: false, error: "登录超时：120秒内未扫码" };
    }

    // Wait for any follow-up redirects to settle
    await page.waitForTimeout(3000);
    console.error(`[kylin-mcp] Final URL: ${page.url()}`);

    const cookies = await captureCookies(context);
    console.error(`[kylin-mcp] Captured ${cookies.length} cookies`);

    // Extract Kylin JWT from sessionStorage and cache for downstream services
    const dmsAuth = await extractKylinToken(page);
    if (dmsAuth) {
      saveDmsAuth(dmsAuth);
      console.error(`[kylin-mcp] Kylin JWT cached for downstream services`);
    } else {
      console.error("[kylin-mcp] No Kylin JWT found in sessionStorage");
    }

    await browser.close();

    if (cookies.length === 0) {
      return { success: false, error: "未捕获到认证cookies，请重新尝试" };
    }

    return { success: true, cookies };
  } catch (err: any) {
    if (browser) await browser.close().catch(() => {});
    return { success: false, error: `登录失败: ${err.message}` };
  }
}

async function captureCookies(context: BrowserContext): Promise<SessionCookie[]> {
  const raw = await context.cookies();

  const relevant = raw.filter(
    (c) =>
      c.domain.includes("kylin") ||
      c.domain.includes("xsyxsc") ||
      c.domain.includes("work.weixin.qq.com")
  );

  return relevant.map((c) => ({
    name: c.name,
    value: c.value,
    domain: c.domain,
    path: c.path,
    expires: c.expires,
    httpOnly: c.httpOnly,
    secure: c.secure,
    sameSite: (c.sameSite as "Strict" | "Lax" | "None") || "Lax",
  }));
}
