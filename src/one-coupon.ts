import { readDmsAuth, DmsAuth } from "./dms.js";

// ── Mk-Boss API ─────────────────────────────────────────────

const MK_BOSS_BASE = "https://mk-boss.xsyxsc.com";
const PLATFORM_KEY = "xsyx-marketing-boss";

export interface CouponQueryParams {
  phone?: string;
  userId?: string;
  ticketId?: string;
  activityId?: string;
  toolName?: string;
  status?: string;
  useChannel?: string;
  payWay?: string;
  current?: number;
  size?: number;
  tmCreateBegin?: string; // yyyy-MM-dd HH:mm:ss
  tmCreateEnd?: string;   // yyyy-MM-dd HH:mm:ss
}

export interface CouponQueryResult {
  success: boolean;
  data?: {
    records: any[];
    total: number;
    current: number;
    size: number;
  };
  error?: string;
  needLogin?: boolean;
}

export async function queryCoupons(
  params: CouponQueryParams
): Promise<CouponQueryResult> {
  // Try to get authorization JWT from DMS cache (populated by kylin_login)
  let auth: DmsAuth | null = readDmsAuth();

  if (!auth || auth.expiryTime <= Math.floor(Date.now() / 1000)) {
    return {
      success: false,
      error: "认证已过期，请先运行 kylin_login 重新登录",
      needLogin: true,
    };
  }

  // Ensure pagination defaults
  params.current = params.current || 1;
  params.size = params.size || 10;

  // Build query string from params
  const queryParts: string[] = [];
  const paramKeys: (keyof CouponQueryParams)[] = [
    "current", "size", "userId", "ticketId", "activityId",
    "toolName", "status", "useChannel", "payWay", "phone",
    "tmCreateBegin", "tmCreateEnd",
  ];
  for (const key of paramKeys) {
    const val = params[key];
    if (val !== undefined && val !== null && val !== "") {
      queryParts.push(`${key}=${encodeURIComponent(String(val))}`);
    }
  }

  // Check that at least one meaningful query param is provided (not pagination)
  const hasQueryParam = ["userId", "ticketId", "activityId", "toolName", "status", "useChannel", "payWay", "phone", "tmCreateBegin", "tmCreateEnd"]
    .some(k => params[k as keyof CouponQueryParams] !== undefined && params[k as keyof CouponQueryParams] !== null && params[k as keyof CouponQueryParams] !== "");
  if (!hasQueryParam) {
    return { success: false, error: "至少需要一个查询参数（phone/userId/ticketId/activityId 等）" };
  }

  const url = `${MK_BOSS_BASE}/marketing/ticket/getTicketes?${queryParts.join("&")}`;

  console.error(`[coupon] Querying: ${url}`);

  const resp = await fetch(url, {
    headers: {
      accept: "application/json, text/plain, */*",
      "accept-language": "zh-CN,zh;q=0.9",
      authorization: auth.authorization,
      "cache-control": "no-cache",
      "content-type": "application/json;charset=utf-8",
      platformkey: PLATFORM_KEY,
      kylinextendattrs: auth.kylinextendattrs,
      origin: "https://medusa-instance.xsyxsc.com",
      referer: "https://medusa-instance.xsyxsc.com/",
      "sec-ch-ua": '"Chromium";v="146", "Not-A.Brand";v="24"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "user-agent": auth.userAgent,
    },
  });

  const httpStatus = resp.status;
  const rawBody = await resp.text();
  console.error(`[coupon] HTTP ${httpStatus}, body: ${rawBody.substring(0, 500)}`);

  let result: any;
  try {
    result = JSON.parse(rawBody);
  } catch {
    return { success: false, error: `API 返回非 JSON (HTTP ${httpStatus}): ${rawBody.substring(0, 200)}` };
  }

  if (result.rspCode !== "success") {
    const msg = result.rspDesc || result.message || `rspCode=${result.rspCode}，无详细信息`;
    if (/未登录|token|认证|授权|401/.test(msg)) {
      return { success: false, needLogin: true, error: msg };
    }
    return { success: false, error: msg };
  }

  const data = result.data || {};
  return {
    success: true,
    data: {
      records: data.records ?? [],
      total: data.total ?? 0,
      current: data.current ?? (params.current || 1),
      size: data.size ?? (params.size || 10),
    },
  };
}
