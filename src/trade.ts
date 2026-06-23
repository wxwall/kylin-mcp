import { homedir } from "os";
import { join } from "path";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { readSession } from "./session-store.js";

// ── Constants ───────────────────────────────────────────────

const TRADE_API_BASE = "https://trade-sea.xsyxsc.com/trade-platform/coastguard";
const TRADE_AUTH_PATH = join(homedir(), ".claude", "trade-auth.json");

const KYLIN = {
  authorize: "https://kylin.xsyxsc.com/oauth/login/page",
  token: "https://kylin.xsyxsc.com/connect/token",
  clientId: "trade-platform-admin",
  redirectUri: "https://sea.xsyxsc.com/",
  scope: "xsyx",
};

// ── Auth cache ──────────────────────────────────────────────

interface TradeAuth {
  bearerToken: string;
  expiryTime: number;
}

function readTradeAuth(): TradeAuth | null {
  if (!existsSync(TRADE_AUTH_PATH)) return null;
  try {
    return JSON.parse(readFileSync(TRADE_AUTH_PATH, "utf-8"));
  } catch {
    return null;
  }
}

function saveTradeAuth(token: string, expiry: number): void {
  writeFileSync(
    TRADE_AUTH_PATH,
    JSON.stringify({ bearerToken: token, expiryTime: expiry }, null, 2),
    "utf-8"
  );
}

// ── Token acquisition (via Kylin SSO session, no browser) ──

async function acquireToken(): Promise<string | null> {
  const session = readSession();
  if (!session?.cookies?.length) {
    console.error("[trade] No Kylin session found");
    return null;
  }

  const cookieStr = session.cookies
    .map((c: any) => `${c.name}=${c.value}`)
    .join("; ");

  const headers: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/149.0.0.0 Safari/537.36",
    Cookie: cookieStr,
  };

  try {
    // Step 1: Call OAuth authorize endpoint with session cookie
    // Kylin sees valid session → returns 302 with ?code= in Location
    const authResp = await fetch(
      `${KYLIN.authorize}?clientId=${KYLIN.clientId}&returnUrl=${encodeURIComponent(KYLIN.redirectUri)}&scope=${KYLIN.scope}`,
      { method: "GET", headers, redirect: "manual" }
    );

    if (authResp.status !== 301 && authResp.status !== 302) {
      console.error(`[trade] Authorize returned ${authResp.status}, session may be expired`);
      return null;
    }

    const location = authResp.headers.get("location");
    if (!location) {
      console.error("[trade] No Location header in authorize response");
      return null;
    }

    const code = new URL(location, KYLIN.redirectUri).searchParams.get("code");
    if (!code) {
      console.error("[trade] No authorization code in redirect URL");
      return null;
    }

    // Step 2: Exchange code for JWT
    const tokenResp = await fetch(KYLIN.token, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: KYLIN.clientId,
        grant_type: "authorization_code",
        code,
        redirect_uri: KYLIN.redirectUri,
      }),
    });

    if (!tokenResp.ok) {
      console.error(`[trade] Token exchange failed: ${tokenResp.status}`);
      return null;
    }

    const tokenData: any = await tokenResp.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      console.error("[trade] No access_token in token response");
      return null;
    }

    // Parse JWT expiry
    let expiry = Math.floor(Date.now() / 1000) + 86400;
    try {
      const payload = accessToken.split(".")[1];
      const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
      const jwtData = JSON.parse(Buffer.from(padded, "base64url").toString("utf-8"));
      expiry = jwtData.exp || expiry;
    } catch {}

    saveTradeAuth(accessToken, expiry);
    console.error(`[trade] Token acquired, expires ${new Date(expiry * 1000).toISOString()}`);
    return accessToken;
  } catch (err: any) {
    console.error(`[trade] Token acquisition failed: ${err.message}`);
    return null;
  }
}

async function ensureTradeToken(): Promise<string | null> {
  const cached = readTradeAuth();
  if (cached && cached.expiryTime > Date.now() / 1000) {
    console.error("[trade] Using cached token");
    return cached.bearerToken;
  }
  return await acquireToken();
}

// ── Data cleaning ───────────────────────────────────────────

function cleanOrderData(data: any): any {
  if (!data) return data;

  const items = (data.orderItemUserList || []).map((item: any) => ({
    subOrderId: item.subOrderId,
    productName: item.productName,
    sku: item.sku,
    qty: item.qty,
    price: item.itemAdjustedPrice,
    supplyPrice: item.supplyPrice,
    commission: item.commission,
    platformAmt: item.platformAmt,
    vendorName: item.vendorName,
    deliveryTime: item.deliveryTime,
    status: item.subOrderStatus,
  }));

  const tickets = (data.orderTicketDTOS || []).map((t: any) => ({
    ticketId: t.ticketId,
    activityName: t.activityName,
    toolName: t.toolName,
    ticketAmt: t.ticketAmt,
    orderLimitAmt: t.orderLimitAmt,
    status: t.ticketStatus,
  }));

  return {
    orderId: data.orderId,
    status: data.orderStatus,
    payStatus: data.payStatus,
    ticketStatus: data.ticketStatus,
    user: {
      id: data.userId,
      name: data.userName,
      wechatName: data.wechatName,
      receiver: data.receiver,
      phone: data.phone,
      address: data.address,
    },
    store: {
      id: data.storeId,
      no: data.storeNo,
      name: data.storeName,
      tel: data.storeTel,
      address: data.storeAddress,
    },
    amounts: {
      totalPrice: data.totalPrice,
      cashAmt: data.totalCashAmt,
      ticketAmt: data.totalTicketAmt,
      commission: data.totalCommission,
      platformAmt: data.totalPlatformAmt,
    },
    time: {
      orderDate: data.orderDate,
      payDate: data.payDate,
      finishDate: data.finishDate,
    },
    area: data.areaName,
    payType: data.payType,
    orderType: data.orderType,
    scene: data.scene,
    deliveryType: data.deliveryType,
    items,
    tickets,
  };
}

// ── Order query ─────────────────────────────────────────────

export async function queryOrder(
  orderId: string,
  subOrderId?: string
): Promise<{
  success: boolean;
  data?: any;
  error?: string;
  needLogin?: boolean;
}> {
  const token = await ensureTradeToken();
  if (!token) {
    return {
      success: false,
      needLogin: true,
      error: "获取 token 失败。请先运行 kylin_login 扫码登录。",
    };
  }

  try {
    const params = new URLSearchParams({ orderId });
    if (subOrderId !== undefined) params.set("subOrderId", subOrderId);

    const resp = await fetch(
      `${TRADE_API_BASE}/order/orderId?${params.toString()}`,
      {
        headers: {
          accept: "application/json, text/plain, */*",
          authorization: `Bearer ${token}`,
          "cache-control": "no-cache",
          "content-type": "application/json;charset=utf-8",
          origin: "https://sea.xsyxsc.com",
          referer: "https://sea.xsyxsc.com/",
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/149.0.0.0 Safari/537.36",
        },
      }
    );

    const result: any = await resp.json();

    if (result.rspCode !== "success" && result.rspCode !== undefined) {
      return {
        success: false,
        error: result.rspDesc || `rspCode=${result.rspCode}`,
        data: result,
      };
    }

    return { success: true, data: cleanOrderData(result.data) };
  } catch (err: any) {
    return { success: false, error: `请求失败: ${err.message}` };
  }
}
