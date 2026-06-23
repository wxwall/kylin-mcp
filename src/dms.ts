import { homedir } from "os";
import { join } from "path";
import { readFileSync, writeFileSync, existsSync } from "fs";

// ── Auth cache ──────────────────────────────────────────────

const DMS_AUTH_PATH = join(homedir(), ".claude", "dms-auth.json");

export interface DmsAuth {
  authorization: string;   // "Bearer <jwt>"
  dmsAuthToken: string;    // UUID
  kylinextendattrs: string; // JSON string with device fingerprint
  userAgent: string;
  loginTime: number;
  expiryTime: number;
}

export function readDmsAuth(): DmsAuth | null {
  if (!existsSync(DMS_AUTH_PATH)) return null;
  try {
    return JSON.parse(readFileSync(DMS_AUTH_PATH, "utf-8"));
  } catch {
    return null;
  }
}

export function isDmsAuthValid(auth: DmsAuth): boolean {
  return auth.expiryTime > Math.floor(Date.now() / 1000);
}

export function saveDmsAuth(auth: DmsAuth): void {
  writeFileSync(DMS_AUTH_PATH, JSON.stringify(auth, null, 2), "utf-8");
}

interface DmsApiResponse {
  code: string;
  message: string;
  status: boolean;
  data?: any[];
  total?: number;
}

export async function dmsApiCall(
  auth: DmsAuth,
  path: string,
  body?: Record<string, unknown>
): Promise<DmsApiResponse> {
  const url = `https://dms.xsyxsc.com${path}`;
  const headers: Record<string, string> = {
    accept: "application/json, text/plain, */*",
    authorization: auth.authorization,
    "dms-auth-token": auth.dmsAuthToken,
    "content-type": "application/json",
    origin: "https://dms.xsyxsc.com",
    referer: "https://dms.xsyxsc.com/",
    "user-agent": auth.userAgent,
    kylinextendattrs: auth.kylinextendattrs,
  };

  const fetchOptions: RequestInit = {
    method: body ? "POST" : "GET",
    headers,
  };
  if (body) {
    fetchOptions.body = JSON.stringify(body);
  }

  const resp = await fetch(url, fetchOptions);
  return resp.json();
}

// ── High-level helpers ──────────────────────────────────────

export async function executeQuery(
  auth: DmsAuth,
  sql: string,
  dbName: string,
  instanceId: number
): Promise<{ success: boolean; data?: any; error?: string; needLogin?: boolean }> {
  const body = {
    dbName,
    schema: null,
    sql,
    id: instanceId,
    size: null,
    _t: Math.floor(Date.now() / 1000),
  };

  const result = await dmsApiCall(auth, "/api/sqlQuery/query", body);

  if (
    result.code === "401" ||
    (result.message && /token is null|未登录|未授权/.test(result.message))
  ) {
    return { success: false, needLogin: true, error: "Token 已过期" };
  }

  if (result.code !== "200") {
    return { success: false, error: `[${result.code}] ${result.message}` };
  }

  // Unwrap nested data structure
  const inner = result.data?.[0];
  const rows = inner?.data ?? result.data ?? [];
  const total = inner?.total ?? rows.length;
  const queryTime = inner?.queryTime ?? "N/A";

  return {
    success: true,
    data: { rows, total, queryTime, sql: inner?.sql ?? sql },
  };
}

export async function listDatabases(
  auth: DmsAuth,
  instanceId: number
): Promise<{ success: boolean; databases?: string[]; error?: string; needLogin?: boolean }> {
  const result = await dmsApiCall(
    auth,
    `/api/obtain/insinfo/localdbname?id=${instanceId}&_t=${Math.floor(Date.now() / 1000)}`
  );

  if (result.code === "401") {
    return { success: false, needLogin: true, error: "Token 已过期" };
  }
  if (result.code !== "200") {
    return { success: false, error: `[${result.code}] ${result.message}` };
  }

  // Response format: data is string[] of database names
  const dbs: string[] = result.data as any ?? [];
  return { success: true, databases: dbs };
}

export async function describeTable(
  auth: DmsAuth,
  instanceId: number,
  dbName: string,
  tableName: string
): Promise<{ success: boolean; columns?: any[]; error?: string; needLogin?: boolean }> {
  const params = new URLSearchParams({
    id: String(instanceId),
    dbName,
    tableName,
    _t: String(Math.floor(Date.now() / 1000)),
  });
  const result = await dmsApiCall(
    auth,
    `/api/obtain/insinfo/show/table?${params.toString()}`
  );

  if (result.code === "401") {
    return { success: false, needLogin: true, error: "Token 已过期" };
  }
  if (result.code !== "200") {
    return { success: false, error: `[${result.code}] ${result.message}` };
  }

  return { success: true, columns: (result.data as any[]) ?? [] };
}

// ── Passive auth check (no browser) ──────────────────────────

/**
 * Checks cached DMS auth. Returns auth if valid, or error prompting
 * the user to run kylin_login. Never opens a browser.
 */
export async function ensureDmsAuth(): Promise<{
  success: boolean;
  auth?: DmsAuth;
  error?: string;
}> {
  const cached = readDmsAuth();
  if (cached && isDmsAuthValid(cached)) {
    return { success: true, auth: cached };
  }

  if (cached) {
    console.error("[dms] Cached auth expired");
  }

  return {
    success: false,
    error: "认证已过期。请先运行 kylin_login 重新扫码登录。",
  };
}
