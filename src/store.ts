import { chromium, Browser, BrowserContext } from "playwright";
import { homedir } from "os";
import { join } from "path";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { readSession } from "./session-store.js";

// ── Constants ───────────────────────────────────────────────

const MALL_STORE_URL =
  "https://mall-store.xsyxsc.com/mall-store/store/queryStoreListForEs";
const STABLE_URL =
  "https://ug-stability.xsyxsc.com/libra/radar/scan/storeDetail";

const MALL_HEADERS: Record<string, string> = {
  accept: "*/*",
  "content-type": "application/x-www-form-urlencoded",
  clientType: "MINI_PROGRAM",
  source: "applet",
  userKey: "667c4a2b-5242-4d52-b001-5ffde645dd60",
  version: "2.12.9",
};

const STABLE_AUTH_PATH = join(homedir(), ".claude", "stable-auth.json");

// ── Store search (no login needed) ───────────────────────────

export async function searchStores(
  storeName: string
): Promise<{ success: boolean; data?: any[]; error?: string }> {
  try {
    const warmupResp = await fetch(MALL_STORE_URL, {
      method: "POST",
      headers: MALL_HEADERS,
      body: new URLSearchParams({
        bizCode: "QUERY_STORE_FOR_ES",
        bizVersion: "660000000009",
        storeName: "warmup",
      }),
    });
    const setCookie = warmupResp.headers.get("set-cookie") || "";

    const headers: Record<string, string> = { ...MALL_HEADERS };
    if (setCookie) headers.cookie = setCookie.split(";")[0];

    const searchResp = await fetch(MALL_STORE_URL, {
      method: "POST",
      headers,
      body: new URLSearchParams({
        bizCode: "QUERY_STORE_FOR_ES",
        bizVersion: "660000000009",
        storeName,
      }),
    });

    const result = await searchResp.json();
    return { success: true, data: result.data ?? [] };
  } catch (err: any) {
    return { success: false, error: `查询失败: ${err.message}` };
  }
}

// ── Store detail (needs Kylin SSO token) ─────────────────────

interface StableAuth {
  bearerToken: string;
  expiryTime: number;
}

function readStableAuth(): StableAuth | null {
  if (!existsSync(STABLE_AUTH_PATH)) return null;
  try {
    return JSON.parse(readFileSync(STABLE_AUTH_PATH, "utf-8"));
  } catch {
    return null;
  }
}

function saveStableAuth(token: string, expiry: number): void {
  writeFileSync(
    STABLE_AUTH_PATH,
    JSON.stringify({ bearerToken: token, expiryTime: expiry }, null, 2),
    "utf-8"
  );
}

async function ensureStableToken(): Promise<string | null> {
  const cached = readStableAuth();
  if (cached && cached.expiryTime > Date.now() / 1000) {
    return cached.bearerToken;
  }

  let browser: Browser | null = null;
  try {
    browser = await chromium.launch({ headless: false });
    const context: BrowserContext = await browser.newContext();

    const session = readSession();
    if (session?.cookies?.length) {
      await context.addCookies(
        session.cookies.map((c) => ({
          name: c.name,
          value: c.value,
          domain: c.domain,
          path: c.path,
          expires: c.expires,
          httpOnly: c.httpOnly,
          secure: c.secure,
          sameSite: (c.sameSite as "Strict" | "Lax" | "None") || "Lax",
        }))
      );
    }

    const page = await context.newPage();

    // Capture the auth code the instant it appears in any URL
    let capturedCode = "";
    page.on("framenavigated", (frame) => {
      if (frame !== page.mainFrame()) return;
      try {
        const u = new URL(frame.url());
        const c = u.searchParams.get("code");
        if (c) capturedCode = c;
      } catch {}
    });

    const loginUrl =
      "https://kylin.xsyxsc.com/oauth/login/page" +
      "?clientId=html-web-stable-platform" +
      "&redirect_uri=https://medusa-instance.xsyxsc.com/" +
      "&response_type=code" +
      "&scope=openid+profile";

    await page.goto(loginUrl, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });
    await page.waitForTimeout(2000);

    // If still on SSO login page, wait for QR scan
    if (page.url().includes("kylin")) {
      console.error("[store] Waiting for QR scan...");
      try {
        await page.waitForNavigation({
          waitUntil: "domcontentloaded",
          timeout: 120_000,
        });
      } catch {
        await browser.close();
        return null;
      }
      await page.waitForTimeout(1000);
    }

    // Try to get the code — 3 sources in order
    let code =
      capturedCode ||
      (() => {
        try {
          return new URL(page.url()).searchParams.get("code") || "";
        } catch {
          return "";
        }
      })() ||
      (await page.evaluate(() => {
        try {
          return new URL(window.location.href).searchParams.get("code") || "";
        } catch {
          return "";
        }
      }));

    if (!code) {
      console.error("[store] No authorization code found in URL");
      await browser.close();
      return null;
    }

    // Exchange code for Bearer token
    const tokenResp = await fetch(
      "https://kylin.xsyxsc.com/connect/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          client_id: "html-web-stable-platform",
          redirect_uri: "https://medusa-instance.xsyxsc.com/",
        }),
      }
    );

    const tokenData: any = await tokenResp.json();
    await browser.close();

    if (!tokenData.access_token) {
      console.error(
        `[store] Token exchange failed: ${JSON.stringify(tokenData)}`
      );
      return null;
    }

    let expiry = Math.floor(Date.now() / 1000) + 86400;
    try {
      const payload = tokenData.access_token.split(".")[1];
      const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
      const jwtData = JSON.parse(
        Buffer.from(padded, "base64url").toString("utf-8")
      );
      expiry = jwtData.exp || expiry;
    } catch {}

    saveStableAuth(tokenData.access_token, expiry);
    console.error(
      `[store] Token saved, expires ${new Date(expiry * 1000).toISOString()}`
    );

    return tokenData.access_token;
  } catch (err: any) {
    if (browser) await browser.close().catch(() => {});
    console.error(`[store] Login failed: ${err.message}`);
    return null;
  }
}

export async function getStoreDetail(
  storeCode: string,
  storeId?: string
): Promise<{
  success: boolean;
  data?: any;
  error?: string;
  needLogin?: boolean;
}> {
  const token = await ensureStableToken();
  if (!token) {
    return {
      success: false,
      needLogin: true,
      error:
        "登录失败或超时。请先运行 kylin_login 后再试，或检查浏览器是否正常。",
    };
  }

  try {
    const resp = await fetch(STABLE_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json;charset=UTF-8",
        authorization: `Bearer ${token}`,
        origin: "https://medusa-instance.xsyxsc.com",
        referer: "https://medusa-instance.xsyxsc.com/",
      },
      body: JSON.stringify({
        storeId: storeId || "",
        storeCode,
        storePhone: "",
      }),
    });

    const result = await resp.json();
    if (result.rspCode !== "success") {
      return {
        success: false,
        error: result.rspDesc || `rspCode=${result.rspCode}`,
      };
    }
    return { success: true, data: result.record ?? result.data };
  } catch (err: any) {
    return { success: false, error: `请求失败: ${err.message}` };
  }
}
