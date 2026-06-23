import { chromium } from "playwright";
import { homedir } from "os";
import { join } from "path";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { readSession } from "./session-store.js";

// ── App list (businessLine-95 营销平台-用户增长) ──────────────

export const TRACK_APPS: Record<string, string> = {
  "businessLine-95:marketing-activity": "marketing-activity",
  "businessLine-95:marketing-activity-management": "marketing-activity-management",
  "businessLine-95:marketing-batch": "marketing-batch",
  "businessLine-95:marketing-bidding": "marketing-bidding",
  "businessLine-95:marketing-card": "marketing-card",
  "businessLine-95:marketing-common": "marketing-common",
  "businessLine-95:marketing-copilot": "marketing-copilot",
  "businessLine-95:marketing-dashboard": "marketing-dashboard",
  "businessLine-95:marketing-draw-engine": "marketing-draw-engine",
  "businessLine-95:marketing-exchange": "marketing-exchange",
  "businessLine-95:marketing-fission": "marketing-fission",
  "businessLine-95:marketing-funds": "marketing-funds",
  "businessLine-95:marketing-intelligence": "marketing-intelligence",
  "businessLine-95:marketing-issue-award": "marketing-issue-award",
  "businessLine-95:marketing-issued-ticket": "marketing-issued-ticket",
  "businessLine-95:marketing-megrez": "marketing-megrez",
  "businessLine-95:marketing-price": "marketing-price",
  "businessLine-95:marketing-relationship": "marketing-relationship",
  "businessLine-95:marketing-shop": "marketing-shop",
  "businessLine-95:marketing-task": "marketing-task",
  "businessLine-95:marketing-ticket-query": "marketing-ticket-query",
  "businessLine-95:marketing-tool-activity": "marketing-tool-activity",
  "businessLine-95:marketing-tool-ticket": "marketing-tool-ticket",
  "businessLine-95:marketing-trans": "marketing-trans",
  "businessLine-95:marketing-uping": "marketing-uping",
  "businessLine-95:marketing-venue": "marketing-venue",
  "businessLine-95:web-marketing-boss": "web-marketing-boss",
  "businessLine-95:web-marketing-prod": "web-marketing-prod",
  "businessLine-95:xsyx-mall-activity-backhome-api": "xsyx-mall-activity-backhome-api",
  "businessLine-95:xsyx-mall-activity-backhome-service": "xsyx-mall-activity-backhome-service",
  "businessLine-95:xsyx-million-coupon": "xsyx-million-coupon",
};

export function searchTrackApps(keyword: string): string[] {
  const q = keyword.toLowerCase();
  return Object.keys(TRACK_APPS).filter(
    (k) => k.toLowerCase().includes(q) || (TRACK_APPS[k]?.toLowerCase() ?? "").includes(q)
  );
}

/** 校验 applicationNames 并转换为 API 短名格式 */
export function validateAndNormalizeApps(
  names: string[]
): { valid: true; apps: string[] } | { valid: false; error: string } {
  if (!names || names.length === 0) {
    return { valid: false, error: "applicationNames 不能为空，请先调 track_apps 查看可选应用并确认后再查询" };
  }
  const unknown: string[] = [];
  const normalized: string[] = [];
  for (const n of names) {
    // Accept both "businessLine-95:marketing-venue" and "marketing-venue"
    if (TRACK_APPS[n]) {
      normalized.push(TRACK_APPS[n]); // full → short
    } else {
      const fullKey = Object.keys(TRACK_APPS).find((k) => TRACK_APPS[k] === n);
      if (fullKey) {
        normalized.push(n); // already short
      } else {
        unknown.push(n);
      }
    }
  }
  if (unknown.length > 0) {
    return {
      valid: false,
      error: `未知应用: ${unknown.join(", ")}。请先调 track_apps 搜索确认正确的应用名。`,
    };
  }
  return { valid: true, apps: normalized };
}

/** 将全名 `businessLine-95:xxx` 转为短名 `xxx` */
export function toShortAppNames(names: string[]): string[] {
  return names.map((n) => TRACK_APPS[n] || n);
}

// ── Auth cache ──────────────────────────────────────────────

const TRACK_AUTH_PATH = join(homedir(), ".claude", "track-auth.json");

interface TrackAuth {
  cookieString: string;
  loginTime: number;
  expiryTime: number;
}

interface TrackQuery {
  applicationNames: string[];
  level: string;
  currentDateTimeBegin: string;
  currentDateTimeEnd: string;
  message?: string;
  traceId?: string;
  ip?: string;
  paging?: { pageNum: number; pageSize: number };
}

// ── Auth helpers ────────────────────────────────────────────

function readTrackAuth(): TrackAuth | null {
  if (!existsSync(TRACK_AUTH_PATH)) return null;
  try {
    return JSON.parse(readFileSync(TRACK_AUTH_PATH, "utf-8"));
  } catch {
    return null;
  }
}

function saveTrackAuth(cookies: { name: string; value: string }[]): void {
  const cookieString = cookies
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  const auth: TrackAuth = {
    cookieString,
    loginTime: Math.floor(Date.now() / 1000),
    expiryTime: Math.floor(Date.now() / 1000) + 82800,
  };
  writeFileSync(TRACK_AUTH_PATH, JSON.stringify(auth, null, 2), "utf-8");
  console.error(`[track] Auth saved, ${cookies.length} cookies`);
}

/** 尝试用 Kylin session cookies 直接调 Track API（无 JWT 时可能会 401） */
async function tryKylinCookies(session: any): Promise<TrackAuth | null> {
  if (!session?.cookies?.length) return null;

  const cookieString = session.cookies
    .map((c: any) => `${c.name}=${c.value}`)
    .join("; ");

  // 快速测试：logCount 最小请求
  const testBody = buildLogCountBody({
    applicationNames: ["marketing-venue"],
    level: "ERROR",
    currentDateTimeBegin: "2000-01-01 00:00:00",
    currentDateTimeEnd: "2000-01-01 00:01:00",
  });

  try {
    const resp = await fetch(`${BASE}/logCount`, {
      method: "POST",
      headers: { ...HEADERS, Cookie: cookieString },
      body: JSON.stringify(testBody),
    });
    const result = await resp.json();
    if (result.status === 200) {
      // Kylin 的 cookies 够用（含 JWT），直接缓存复用
      const now = Date.now() / 1000;
      const expiresList = session.cookies
        .map((c: any) => c.expires)
        .filter((e: number) => e > 0);
      saveTrackAuth(session.cookies);
      return readTrackAuth();
    }
  } catch {
    // 网络错误，fall through
  }
  return null;
}

/** 在浏览器中完成 Track OAuth 授权（Kylin 会话有效时自动跳转，无需扫码） */
async function doTrackOAuth(session: any): Promise<TrackAuth | null> {
  let browser: any = null;
  try {
    browser = await chromium.launch({ headless: false });
    const context = await browser.newContext();

    // 注入 Kylin 会话 cookies
    if (session?.cookies?.length) {
      await context.addCookies(
        session.cookies.map((c: any) => ({
          name: c.name, value: c.value, domain: c.domain, path: c.path,
          expires: c.expires, httpOnly: c.httpOnly, secure: c.secure,
          sameSite: c.sameSite || "Lax",
        }))
      );
    }

    const page = await context.newPage();

    // 先访问 Kylin 首页建立会话，再跳 OAuth 授权页（防止 CSRF/referrer 校验失败）
    console.error("[track] 访问 Kylin 首页...");
    await page.goto("https://kylin.xsyxsc.com", { waitUntil: "domcontentloaded", timeout: 15000 });
    await page.waitForTimeout(2000);

    const oauthUrl =
      "https://kylin.xsyxsc.com/oauth/login/page" +
      "?clientId=xsyx-middleware-tracking" +
      "&returnUrl=http%3A%2F%2Ftrack.xsyxsc.com%2FkylinLoginSuccessUrl" +
      "&scope=openid+profile+sso_admin+offline_access";

    console.error("[track] 跳转 OAuth 授权页...");
    await page.goto(oauthUrl, { waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(3000);

    // 如果页面还在 Kylin 域且不是回调 URL，说明正在自动授权跳转
    if (page.url().includes("kylin") && !page.url().includes("kylinLoginSuccessUrl")) {
      console.error("[track] 等待 Kylin 授权自动跳转...");
      try {
        await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 60_000 });
      } catch {
        console.error("[track] 授权跳转超时（可能 Kylin 会话已过期）");
        await browser.close();
        return null;
      }
      await page.waitForTimeout(3000);
    }

    // 捕获 cookies（含 JWT）
    const allCookies = await context.cookies();
    // 筛选含 JWT 的 cookie
    const jwtCookies = allCookies.filter(
      (c: any) =>
        ["Authorization", "id_token", "refresh_token"].includes(c.name) ||
        c.domain.includes("kylin") ||
        c.domain.includes("xsyxsc")
    );

    if (!jwtCookies.some((c: any) => ["Authorization", "id_token"].includes(c.name))) {
      console.error("[track] 未获取到 JWT cookies，继续尝试已有 cookies");
    }

    saveTrackAuth(jwtCookies);
    await browser.close();
    return readTrackAuth();
  } catch (err: any) {
    if (browser) await browser.close().catch(() => {});
    console.error(`[track] OAuth 失败: ${err.message}`);
    return null;
  }
}

async function ensureTrackAuth(): Promise<TrackAuth | null> {
  // 1. 优先用缓存的 Track auth
  const cached = readTrackAuth();
  if (cached && cached.expiryTime > Date.now() / 1000) return cached;

  // 2. 检查 Kylin 会话
  const session = readSession();
  if (!session?.cookies?.length) return null;

  // 3. 过期检查
  const now = Date.now() / 1000;
  const expiresList = session.cookies
    .map((c: any) => c.expires)
    .filter((e: number) => e > 0);
  if (expiresList.length > 0 && Math.min(...expiresList) < now) return null;

  // 4. 尝试直接用 Kylin cookies（可能含 JWT）
  const directAuth = await tryKylinCookies(session);
  if (directAuth) return directAuth;

  // 5. 浏览器 OAuth 授权（Kylin 会话有效时自动跳转，无需用户扫码）
  console.error("[track] Kylin 会话有效，自动获取 JWT token...");
  return await doTrackOAuth(session);
}

// ── API calls ───────────────────────────────────────────────

const BASE = "https://track.xsyxsc.com/apis/statistics/applog";

const HEADERS = {
  Accept: "application/json, text/plain, */*",
  "Content-Type": "application/json",
  Origin: "https://track.xsyxsc.com",
  Referer: "https://track.xsyxsc.com/logs/applog",
  "X-Requested-With": "XMLHttpRequest",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/149.0.0.0 Safari/537.36",
};

function buildLogCountBody(q: TrackQuery): Record<string, unknown> {
  const pageSize = Math.min(q.paging?.pageSize ?? 50, 50);
  return {
    applicationNames: toShortAppNames(q.applicationNames),
    applicationName: "",
    clazz: "",
    currentDateTimeBegin: q.currentDateTimeBegin,
    currentDateTimeEnd: q.currentDateTimeEnd,
    currentDateTimeType: 0,
    errorCode: "",
    eventId: "",
    ip: q.ip ?? "",
    level: q.level,
    message: q.message ?? "",
    methodName: "",
    sortByCurrentDateTime: "false",
    spanId: "",
    threadId: "",
    traceId: q.traceId ?? "",
    queryStr: "",
    timeScale: "auto",
    checkedQuery: false,
    evn: "",
    activeQuick: "",
    paging: { pageNum: 1, pageSize },
    dynamicFilterList: [],
  };
}

function buildSearchBody(q: TrackQuery): Record<string, unknown> {
  const pageSize = Math.min(q.paging?.pageSize ?? 10, 10);
  return {
    ...buildLogCountBody(q),
    paging: { pageNum: q.paging?.pageNum ?? 1, pageSize },
  };
}

async function apiCall(
  auth: TrackAuth,
  endpoint: string,
  body: Record<string, unknown>
): Promise<any> {
  const resp = await fetch(`${BASE}${endpoint}`, {
    method: "POST",
    headers: { ...HEADERS, Cookie: auth.cookieString },
    body: JSON.stringify(body),
  });
  return resp.json();
}

// ── Public functions ────────────────────────────────────────

export async function trackLogCount(
  query: TrackQuery
): Promise<{
  success: boolean;
  total?: number;
  data?: any;
  error?: string;
  needLogin?: boolean;
}> {
  const auth = await ensureTrackAuth();
  if (!auth) return { success: false, needLogin: true, error: "认证失败" };

  const body = buildLogCountBody(query);
  const result = await apiCall(auth, "/logCount", body);

  if (result.status === 401)
    return { success: false, needLogin: true, error: "Token 过期" };
  if (result.status !== 200)
    return { success: false, error: result.message || `status=${result.status}` };

  const series = result.data?.series?.[0]?.data;
  const total = Array.isArray(series) ? series.reduce((a: number, b: number) => a + b, 0) : 0;

  return { success: true, total, data: result.data };
}

export async function trackSearch(
  query: TrackQuery
): Promise<{
  success: boolean;
  data?: any;
  error?: string;
  needLogin?: boolean;
}> {
  const auth = await ensureTrackAuth();
  if (!auth) return { success: false, needLogin: true, error: "认证失败" };

  const body = buildSearchBody(query);
  const result = await apiCall(auth, "/search", body);

  if (result.status === 401)
    return { success: false, needLogin: true, error: "Token 过期" };
  if (result.status !== 200)
    return { success: false, error: result.message || `status=${result.status}` };

  const datas = result.data?.datas ?? [];
  const total = result.data?.total ?? 0;

  // Simplify each log entry
  const logs = datas.map((r: any, i: number) => {
    const fields: Record<string, string> = {};
    for (const td of r.tableData || []) fields[td.key] = td.value;
    return {
      index: i + 1,
      time: (fields.currentDateTime || "").substring(0, 19),
      class: (fields.class || "").split(".").pop(),
      ip: fields.ip || "",
      app: fields.applicationName || "",
      message: (fields.message || "").substring(0, 500),
    };
  });

  return { success: true, data: { total, logs } };
}

export function trackAuthStatus(): {
  valid: boolean;
  loginTime?: string;
  expiryTime?: string;
  note?: string;
} {
  const trackAuth = readTrackAuth();
  const session = readSession();

  if (trackAuth && trackAuth.expiryTime > Date.now() / 1000) {
    return {
      valid: true,
      loginTime: new Date(trackAuth.loginTime * 1000).toISOString(),
      expiryTime: new Date(trackAuth.expiryTime * 1000).toISOString(),
      note: "JWT 缓存有效",
    };
  }

  if (!session?.cookies?.length) {
    return { valid: false, note: "Kylin 会话不存在，请运行 kylin_login 扫码登录" };
  }

  const now = Date.now() / 1000;
  const expiresList = session.cookies
    .map((c: any) => c.expires)
    .filter((e: number) => e > 0);

  if (expiresList.length > 0 && Math.min(...expiresList) < now) {
    return {
      valid: false,
      loginTime: session.savedAt,
      expiryTime: new Date(Math.min(...expiresList) * 1000).toISOString(),
      note: "Kylin 会话已过期，请重新运行 kylin_login",
    };
  }

  return {
    valid: true,
    loginTime: session.savedAt,
    expiryTime: expiresList.length > 0
      ? new Date(Math.min(...expiresList) * 1000).toISOString()
      : new Date((now + 82800) * 1000).toISOString(),
    note: "Kylin 会话有效，JWT 需要首次查询时自动获取",
  };
}
