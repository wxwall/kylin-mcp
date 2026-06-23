/**
 * Track 日志聚合清洗脚本
 * 用法: node track-aggregate.mjs < query.json
 *
 * query.json 格式:
 * {
 *   "applicationNames": ["businessLine-95:marketing-venue"],
 *   "level": "ERROR",
 *   "currentDateTimeBegin": "2026-06-23 10:00:00",
 *   "currentDateTimeEnd": "2026-06-23 11:00:00",
 *   "message": "",
 *   "traceId": "",
 *   "ip": ""
 * }
 *
 * 输出聚合后的 JSON，包含每条消息的唯一样本和聚合统计。
 */

import { homedir } from "os";
import { join } from "path";
import { readFileSync, existsSync } from "fs";

const KYLIN_SESSION_PATH = join(homedir(), ".claude", "kylin-session.json");
const TRACK_AUTH_PATH = join(homedir(), ".claude", "track-auth.json");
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

// ── Auth (prefer JWT from track-auth, fallback to Kylin session) ─

function getCookieString() {
  // 1. Try track-auth.json (JWT cookies)
  if (existsSync(TRACK_AUTH_PATH)) {
    try {
      const auth = JSON.parse(readFileSync(TRACK_AUTH_PATH, "utf-8"));
      if (auth.cookieString && auth.expiryTime > Date.now() / 1000) {
        return auth.cookieString;
      }
    } catch {}
  }

  // 2. Fallback to Kylin session cookies
  if (!existsSync(KYLIN_SESSION_PATH)) return null;
  try {
    const session = JSON.parse(readFileSync(KYLIN_SESSION_PATH, "utf-8"));
    if (!session?.cookies?.length) return null;
    return session.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  } catch {
    return null;
  }
}

// ── API call ────────────────────────────────────────────────────

async function apiCall(cookieString, endpoint, body) {
  const resp = await fetch(`${BASE}${endpoint}`, {
    method: "POST",
    headers: { ...HEADERS, Cookie: cookieString },
    body: JSON.stringify(body),
  });
  return resp.json();
}

// ── Log normalization for dedup ─────────────────────────────────

function normalizeMessage(msg) {
  if (!msg) return "";
  return msg
    // 去掉 traceId/trace_id=xxx
    .replace(/trace[Ii][Dd][=:][\w-]+/g, "traceId=*")
    // 去掉 spanId=xxx
    .replace(/span[Ii][Dd][=:][\w-]+/g, "spanId=*")
    // 去掉 orderId/order_id=xxx
    .replace(/order[Ii][Dd][=:]\d+/g, "orderId=*")
    // 去掉 skuId=xxx
    .replace(/sku[Ii][Dd][=:]\d+/g, "skuId=*")
    // 去掉 storeId=xxx
    .replace(/store[Ii][Dd][=:]\d+/g, "storeId=*")
    // 去掉 userId=xxx
    .replace(/user[Ii][Dd][=:]\d+/g, "userId=*")
    // 去掉活动ID/券ID等纯数字ID (8位以上数字)
    .replace(/\b\d{8,}\b/g, "ID")
    // 去掉括号里的时间戳 2026-06-23 10:00:00.123
    .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}[\\.]?\d*/g, "TIMESTAMP")
    // 去掉 UUID
    .replace(/[\w-]{36,}/g, "UUID")
    // 合并空白
    .replace(/\s+/g, " ")
    .trim();
}

// ── Build search body ──────────────────────────────────────────

function buildSearchBody(q, pageNum, pageSize) {
  return {
    applicationNames: [q.applicationNames?.[0]?.replace(/^businessLine-\d+:/, "") || ""],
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
    paging: { pageNum, pageSize },
    dynamicFilterList: [],
  };
}

// ── Parse log entry ───────────────────────────────────────────

function parseLogEntry(datum) {
  const fields = {};
  for (const td of datum.tableData || []) fields[td.key] = td.value;
  return {
    time: (fields.currentDateTime || "").substring(0, 19),
    ip: fields.ip || "",
    app: fields.applicationName || "",
    message: (fields.message || "").substring(0, 500),
    traceId: fields.traceId || "",
  };
}

// ── Main ────────────────────────────────────────────────────────

async function main() {
  // Read query: from file arg (first CLI arg) or stdin
  let raw;
  if (process.argv[2]) {
    raw = readFileSync(process.argv[2], "utf-8");
  } else {
    raw = readFileSync(process.stdin.fd, "utf-8");
  }
  const query = JSON.parse(raw);

  // Validate
  if (!query.applicationNames?.length || !query.level || !query.currentDateTimeBegin || !query.currentDateTimeEnd) {
    console.error(JSON.stringify({ error: "缺少必要参数: applicationNames, level, currentDateTimeBegin, currentDateTimeEnd" }));
    process.exit(1);
  }

  // Auth from track-auth.json (JWT) or Kylin session
  const cookieString = getCookieString();
  if (!cookieString) {
    console.error(JSON.stringify({ error: "未找到有效的认证信息，请先运行 kylin_login 扫码登录" }));
    process.exit(1);
  }

  // Paginate all pages (pageSize=10)
  const pageSize = 10;
  let allLogs = [];
  let pageNum = 1;
  let total = 0;

  while (true) {
    const body = buildSearchBody(query, pageNum, pageSize);
    const result = await apiCall(cookieString, "/search", body);

    if (result.status === 401) {
      console.error(JSON.stringify({ error: "Token 过期", needLogin: true }));
      process.exit(1);
    }
    if (result.status !== 200) {
      console.error(JSON.stringify({ error: result.message || `API error status=${result.status}` }));
      process.exit(1);
    }

    const datas = result.data?.datas ?? [];
    total = result.data?.total ?? 0;

    for (const datum of datas) {
      allLogs.push(parseLogEntry(datum));
    }

    if (pageNum * pageSize >= total || datas.length === 0) break;
    pageNum++;
  }

  // ── Aggregate ──────────────────────────────────────────────
  const groups = new Map(); // normalizedMessage -> { messages: Set, logs: [], times: [], ips: Set, traceIds: Set }

  for (const log of allLogs) {
    const key = normalizeMessage(log.message);
    if (!groups.has(key)) {
      groups.set(key, {
        normalized: key,
        originalMessages: new Set(),
        logs: [],
        times: [],
        ips: new Set(),
        traceIds: new Set(),
      });
    }
    const g = groups.get(key);
    g.originalMessages.add(log.message);
    g.logs.push(log);
    g.times.push(log.time);
    if (log.ip) g.ips.add(log.ip);
    if (log.traceId) g.traceIds.add(log.traceId);
  }

  // Sort groups by count desc, pick one sample per group
  const sorted = [...groups.entries()]
    .map(([key, g]) => ({
      normalizedMessage: key,
      count: g.logs.length,
      timeRange: g.times.length > 1
        ? `${g.times.sort()[0]} ~ ${g.times.sort()[g.times.length - 1]}`
        : g.times[0] || "",
      uniqueIPs: [...g.ips],
      uniqueTraceIds: [...g.traceIds].slice(0, 5), // max 5 traceIds
      variationsCount: g.originalMessages.size,    // 同一归一化下的原始消息差异数
      // 取第一条消息作为样本
      sample: g.logs[0],
    }))
    .sort((a, b) => b.count - a.count);

  console.log(JSON.stringify({
    success: true,
    totalRaw: allLogs.length,
    uniqueGroups: sorted.length,
    groups: sorted,
  }, null, 2));
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message }));
  process.exit(1);
});
