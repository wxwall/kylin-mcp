import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { performLogin } from "./login.js";
import {
  readSession,
  writeSession,
  clearSession,
  getSessionPath,
} from "./session-store.js";
import {
  ensureDmsAuth,
  readDmsAuth,
  executeQuery,
  listDatabases,
  describeTable,
} from "./dms.js";
import { lookupTable, INSTANCE_META } from "./table-mapping.js";
import { queryCoupons } from "./one-coupon.js";
import { searchStores, getStoreDetail } from "./store.js";
import { trackLogCount, trackSearch, trackAuthStatus, searchTrackApps, TRACK_APPS, validateAndNormalizeApps } from "./track.js";
import { queryOrder } from "./trade.js";

const server = new Server(
  { name: "kylin-mcp", version: "1.1.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // ── Kylin SSO ──
    {
      name: "kylin_login",
      description:
        "打开浏览器并导航至 Kylin SSO 统一认证页面。用户使用企业微信扫码登录后，自动捕获并保存认证 cookies。",
      inputSchema: {
        type: "object",
        properties: {
          sessionFile: {
            type: "string",
            description: "可选。session 文件保存路径，默认 ~/.claude/kylin-session.json",
          },
        },
      },
    },
    {
      name: "kylin_check_session",
      description: "检查已保存的 Kylin SSO 会话是否仍然有效。",
      inputSchema: {
        type: "object",
        properties: {
          sessionFile: { type: "string", description: "可选。session 文件路径" },
        },
      },
    },
    {
      name: "kylin_clear_session",
      description: "删除已保存的 Kylin SSO 会话缓存文件。",
      inputSchema: {
        type: "object",
        properties: {
          sessionFile: { type: "string", description: "可选。session 文件路径" },
        },
      },
    },

    // ── DMS ──
    {
      name: "dms_login",
      description:
        "检查 DMS 认证缓存状态。认证由 kylin_login 统一管理，无需单独登录。" ,
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "dms_auth_status",
      description: "检查 DMS 认证缓存是否存在且未过期。",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "dms_query",
      description:
        "在 DMS 生产数据库上执行 SQL 查询（仅 SELECT）。认证复用 kylin_login 缓存。返回 rows/total/queryTime。" ,
      inputSchema: {
        type: "object",
        properties: {
          sql: { type: "string", description: "SQL 查询语句（仅允许 SELECT）" },
          dbName: { type: "string", description: "数据库名称" },
          instanceId: {
            type: "number",
            description:
              "实例 ID：150=营销基础, 162=券0-1, 149=券2-3, 148=券4-5, 147=券6-7, 488=polarDB",
          },
        },
        required: ["sql", "dbName", "instanceId"],
      },
    },
    {
      name: "dms_list_databases",
      description: "列出指定 DMS 实例下的所有数据库。",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: {
            type: "number",
            description: "实例 ID（150/162/149/148/147/488）",
          },
        },
        required: ["instanceId"],
      },
    },
    {
      name: "dms_describe_table",
      description: "查看 DMS 数据库中某张表的结构（列名、类型、注释）。",
      inputSchema: {
        type: "object",
        properties: {
          instanceId: { type: "number", description: "实例 ID" },
          dbName: { type: "string", description: "数据库名称" },
          tableName: { type: "string", description: "表名" },
        },
        required: ["instanceId", "dbName", "tableName"],
      },
    },
    {
      name: "dms_table_lookup",
      description:
        "根据表名查找对应的 instanceId 和 dbName。输入完整表名（含或不含分片后缀 _N）即可获得匹配的实例和数据库。支持精确匹配和模糊匹配。查询表数据前，可先用此工具确定表在哪个实例和数据库中。",
      inputSchema: {
        type: "object",
        properties: {
          tableName: {
            type: "string",
            description: "表名，如 t_marketing_activity、t_integral_account_5 等",
          },
        },
        required: ["tableName"],
      },
    },
    {
      name: "coupon_query",
      description:
        "查询营销优惠券/卡券数据。通过营销中台 Boss API (mk-boss) 查询用户优惠券列表。认证自动复用 DMS/Kylin 缓存。支持按手机号、用户ID、券ID、活动ID、券名、状态、时间范围等维度查询。金额单位均为分。",
      inputSchema: {
        type: "object",
        properties: {
          phone: { type: "string", description: "手机号（推荐，最常用）" },
          userId: { type: "string", description: "用户系统 ID" },
          ticketId: { type: "string", description: "券工具编号" },
          activityId: { type: "string", description: "营销活动 ID" },
          toolName: { type: "string", description: "券名称，模糊匹配" },
          status: { type: "string", description: "券状态过滤" },
          useChannel: { type: "string", description: "使用渠道过滤" },
          payWay: { type: "string", description: "支付方式过滤" },
          current: { type: "number", description: "页码，默认 1" },
          size: { type: "number", description: "每页条数，默认 10" },
          tmCreateBegin: { type: "string", description: "创建时间起始，格式 yyyy-MM-dd HH:mm:ss" },
          tmCreateEnd: { type: "string", description: "创建时间结束，格式 yyyy-MM-dd HH:mm:ss" },
        },
      },
    },
    {
      name: "store_search",
      description:
        "按门店名称模糊搜索，返回门店列表（无需登录）。支持输入门店名称关键词。",
      inputSchema: {
        type: "object",
        properties: {
          storeName: {
            type: "string",
            description: "门店名称关键词",
          },
        },
        required: ["storeName"],
      },
    },
    {
      name: "store_detail",
      description:
        "按门店编码或门店ID查询门店详细信息（含经营区域、门店电话、交易日等）。支持自动识别：4开头为门店编码(storeCode)，6开头为门店ID(storeId)。推荐直接输入门店编码/ID，系统自动处理。需要 Kylin SSO 登录，首次使用可能打开浏览器扫码。",
      inputSchema: {
        type: "object",
        properties: {
          storeCode: {
            type: "string",
            description:
              "门店编码（4开头）或门店ID（6开头）。4开头自动当storeCode，6开头自动当storeId。",
          },
          storeId: {
            type: "string",
            description: "可选。如明确知道门店ID，可在此传入",
          },
        },
        required: ["storeCode"],
      },
    },
    {
      name: "track_apps",
      description:
        "列出 Track 日志平台可查询的营销线应用列表（共 31 个）。支持关键词搜索。查询日志前建议先用此工具确认 applicationNames 的正确拼写。",
      inputSchema: {
        type: "object",
        properties: {
          keyword: {
            type: "string",
            description: "可选。关键词搜索，如 venue、coupon、backhome",
          },
        },
      },
    },
    {
      name: "track_auth_status",
      description: "检查 Track 日志平台认证缓存的时效性。",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "track_log_count",
      description:
        "查询 Track 日志平台中匹配条件的日志命中数（轻量接口）。必须先调 track_apps 确认应用名，禁止猜测。命中数 < 50 再调 track_search 拉详情。时间范围 ≤ 1 小时，level 不能为空。",
      inputSchema: {
        type: "object",
        properties: {
          applicationNames: {
            type: "array",
            items: { type: "string" },
            description: "应用名数组，如 [\"businessLine-95:marketing-venue\"]",
          },
          level: {
            type: "string",
            description: "日志级别 (ERROR/WARN/INFO/DEBUG)，不能为空",
          },
          currentDateTimeBegin: {
            type: "string",
            description: "开始时间，格式 yyyy-MM-dd HH:mm:ss",
          },
          currentDateTimeEnd: {
            type: "string",
            description: "结束时间，格式 yyyy-MM-dd HH:mm:ss，与开始时间间隔 ≤ 1 小时",
          },
          message: { type: "string", description: "关键词模糊匹配" },
          traceId: { type: "string", description: "链路追踪 ID" },
          ip: { type: "string", description: "机器 IP" },
        },
        required: ["applicationNames", "level", "currentDateTimeBegin", "currentDateTimeEnd"],
      },
    },
    {
      name: "track_search",
      description:
        "查询 Track 日志详情。必须先调 track_apps 确认应用名，禁止猜测。建议先调 track_log_count 确认命中数 < 50 再拉详情。时间范围 ≤ 1 小时，level 不能为空，pageSize ≤ 10。",
      inputSchema: {
        type: "object",
        properties: {
          applicationNames: {
            type: "array",
            items: { type: "string" },
            description: "应用名数组",
          },
          level: { type: "string", description: "日志级别 (ERROR/WARN/INFO/DEBUG)" },
          currentDateTimeBegin: { type: "string", description: "开始时间 yyyy-MM-dd HH:mm:ss" },
          currentDateTimeEnd: { type: "string", description: "结束时间 yyyy-MM-dd HH:mm:ss" },
          message: { type: "string", description: "关键词" },
          traceId: { type: "string", description: "链路追踪 ID" },
          ip: { type: "string", description: "机器 IP" },
          pageNum: { type: "number", description: "页码，默认 1" },
          pageSize: { type: "number", description: "每页条数，默认 10，最大 10" },
        },
        required: ["applicationNames", "level", "currentDateTimeBegin", "currentDateTimeEnd"],
      },
    },
    {
      name: "order_query",
      description:
        "查询交易订单详情。通过 trade-sea.xsyxsc.com 接口查询订单信息。需要先运行 kylin_login 获取认证会话，首次使用会自动打开浏览器获取授权。",
      inputSchema: {
        type: "object",
        properties: {
          orderId: {
            type: "string",
            description: "订单 ID，必填",
          },
          subOrderId: {
            type: "string",
            description: "子订单 ID，可选",
          },
        },
        required: ["orderId"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const sessionFile = (args as any)?.sessionFile;

  switch (name) {
    // ── Kylin SSO handlers ──
    case "kylin_login": {
      const result = await performLogin();
      if (result.success && result.cookies) {
        const savedPath = writeSession(result.cookies, sessionFile);
        return {
          content: [
            {
              type: "text",
              text: `登录成功！已保存 ${result.cookies.length} 个 cookies 到 ${savedPath}`,
            },
          ],
        };
      }
      return {
        content: [{ type: "text", text: result.error || "登录失败：未知错误" }],
        isError: true,
      };
    }

    case "kylin_check_session": {
      const session = readSession(sessionFile);
      if (!session) {
        return {
          content: [
            {
              type: "text",
              text: `会话不存在 (${getSessionPath(sessionFile)})。请先运行 kylin_login。`,
            },
          ],
        };
      }
      const age = Date.now() - new Date(session.savedAt).getTime();
      const ageMin = Math.round(age / 60000);
      return {
        content: [
          {
            type: "text",
            text:
              `会话已缓存 (${getSessionPath(sessionFile)})\n` +
              `- 保存时间: ${session.savedAt} (${ageMin} 分钟前)\n` +
              `- Cookies 数量: ${session.cookies.length}\n` +
              `- 注意: 未做在线验证，如需确认有效性请直接使用目标工具测试。`,
          },
        ],
      };
    }

    case "kylin_clear_session": {
      clearSession(sessionFile);
      return {
        content: [
          { type: "text", text: `会话已清除: ${getSessionPath(sessionFile)}` },
        ],
      };
    }

    // ── DMS handlers ──
    case "dms_login": {
      const { ensureDmsAuth } = await import("./dms.js");
      const result = await ensureDmsAuth();
      if (result.success && result.auth) {
        return {
          content: [
            {
              type: "text",
              text:
                `DMS 认证有效（由 kylin_login 提供）\n` +
                `- authorization: ${result.auth.authorization.substring(0, 30)}...\n` +
                `- dmsAuthToken: ${result.auth.dmsAuthToken}\n` +
                `- 过期时间: ${new Date(result.auth.expiryTime * 1000).toISOString()}`,
            },
          ],
        };
      }
      return {
        content: [{ type: "text", text: "DMS 认证不存在或已过期。请先运行 kylin_login 扫码登录。"  }],
        isError: true,
      };
    }

    case "dms_auth_status": {
      const auth = readDmsAuth();
      if (!auth) {
        return {
          content: [{ type: "text", text: "DMS 认证缓存不存在。请先运行 kylin_login。" }],
        };
      }
      const valid = auth.expiryTime > Math.floor(Date.now() / 1000);
      return {
        content: [
          {
            type: "text",
            text:
              `DMS 认证状态: ${valid ? "有效" : "已过期"}\n` +
              `- 登录时间: ${new Date(auth.loginTime * 1000).toISOString()}\n` +
              `- 过期时间: ${new Date(auth.expiryTime * 1000).toISOString()}\n` +
              `- authorization 前缀: ${auth.authorization.substring(0, 30)}...`,
          },
        ],
      };
    }

    case "dms_query": {
      const { sql, dbName, instanceId } = args as {
        sql: string;
        dbName: string;
        instanceId: number;
      };

      // Safety: deny non-SELECT
      if (!/^\s*SELECT\b/i.test(sql.trim())) {
        return {
          content: [
            {
              type: "text",
              text: "仅允许 SELECT 查询。INSERT/UPDATE/DELETE/DROP/ALTER 等操作被拒绝。",
            },
          ],
          isError: true,
        };
      }

      const authResult = await ensureDmsAuth();
      if (!authResult.success || !authResult.auth) {
        return {
          content: [
            { type: "text", text: authResult.error || "DMS 认证失败，请先运行 kylin_login" },
          ],
          isError: true,
        };
      }

      const queryResult = await executeQuery(
        authResult.auth,
        sql,
        dbName,
        instanceId
      );

      if (queryResult.needLogin) {
        // Token expired mid-session — rare but possible
        return {
          content: [
            {
              type: "text",
              text: "DMS Token 已过期，请先运行 kylin_login 重新认证。",
            },
          ],
          isError: true,
        };
      }

      if (!queryResult.success) {
        return {
          content: [
            { type: "text", text: `查询失败: ${queryResult.error}` },
          ],
          isError: true,
        };
      }

      const { rows, total, queryTime } = queryResult.data!;
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              { rows, total, queryTime },
              null,
              2
            ),
          },
        ],
      };
    }

    case "dms_list_databases": {
      const { instanceId } = args as { instanceId: number };

      const authResult = await ensureDmsAuth();
      if (!authResult.success || !authResult.auth) {
        return {
          content: [
            { type: "text", text: authResult.error || "DMS 认证失败，请先运行 kylin_login" },
          ],
          isError: true,
        };
      }

      const result = await listDatabases(authResult.auth, instanceId);
      if (result.needLogin) {
        return {
          content: [
            { type: "text", text: "DMS Token 已过期，请先运行 kylin_login 重新认证。" },
          ],
          isError: true,
        };
      }
      if (!result.success) {
        return {
          content: [
            { type: "text", text: `查询失败: ${result.error}` },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `实例 ${instanceId} 数据库列表:\n${(result.databases ?? []).join("\n")}`,
          },
        ],
      };
    }

    case "dms_describe_table": {
      const { instanceId, dbName, tableName } = args as {
        instanceId: number;
        dbName: string;
        tableName: string;
      };

      const authResult = await ensureDmsAuth();
      if (!authResult.success || !authResult.auth) {
        return {
          content: [
            { type: "text", text: authResult.error || "DMS 认证失败，请先运行 kylin_login" },
          ],
          isError: true,
        };
      }

      const result = await describeTable(
        authResult.auth,
        instanceId,
        dbName,
        tableName
      );
      if (result.needLogin) {
        return {
          content: [
            { type: "text", text: "DMS Token 已过期，请先运行 kylin_login 重新认证。" },
          ],
          isError: true,
        };
      }
      if (!result.success) {
        return {
          content: [
            { type: "text", text: `查询失败: ${result.error}` },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ tableName, dbName, columns: result.columns }, null, 2),
          },
        ],
      };
    }

    case "dms_table_lookup": {
      const { tableName } = args as { tableName: string };

      const result = lookupTable(tableName);

      let text = `表名: ${tableName}\n\n`;

      if (result.exact) {
        const meta = INSTANCE_META[result.exact.instanceId];
        text +=
          `## 精确匹配\n` +
          `- 表名: ${result.exact.tableName}\n` +
          `- 实例: ${result.exact.instanceId} (${meta?.name ?? "未知"})\n` +
          `- 数据库: ${result.exact.dbName}\n` +
          `- 注释: ${result.exact.comment}\n` +
          (result.exact.sharded ? "- ⚠️ 分片表，查询时需指定具体分片后缀（_0 ~ _127）\n" : "") +
          `\n` +
          `用法: dms_query(dbName="${result.exact.dbName}", instanceId=${result.exact.instanceId}, sql="SELECT ... FROM ${result.exact.tableName}${result.exact.sharded ? "_N" : ""} LIMIT 20")\n`;
      }

      if (result.allMatches.length > 1 || !result.exact) {
        text +=
          `## 匹配结果（共 ${result.allMatches.length} 条）\n\n` +
          result.allMatches
            .map((m) => {
              const meta = INSTANCE_META[m.instanceId];
              return `- \`${m.tableName}\` → 实例 ${m.instanceId} (${meta?.name ?? "?"}) / ${m.dbName} — ${m.comment}${m.sharded ? " [分片表]" : ""}`;
            })
            .join("\n");
      }

      if (result.allMatches.length === 0) {
        text += `未找到匹配项。可用以下实例逐个搜索:\n`;
        Object.entries(INSTANCE_META).forEach(([id, meta]) => {
          text += `- ${id}: ${meta.name} — 运行 dms_query 在 information_schema 搜索\n`;
        });
        text += `\nSQL: SELECT TABLE_SCHEMA, TABLE_NAME FROM information_schema.TABLES WHERE TABLE_NAME LIKE '%<关键词>%'`;
      }

      return { content: [{ type: "text", text }] };
    }

    case "coupon_query": {
      const params = args as Record<string, unknown>;

      const result = await queryCoupons({
        phone: params.phone as string | undefined,
        userId: params.userId as string | undefined,
        ticketId: params.ticketId as string | undefined,
        activityId: params.activityId as string | undefined,
        toolName: params.toolName as string | undefined,
        status: params.status as string | undefined,
        useChannel: params.useChannel as string | undefined,
        payWay: params.payWay as string | undefined,
        current: params.current as number | undefined,
        size: params.size as number | undefined,
        tmCreateBegin: params.tmCreateBegin as string | undefined,
        tmCreateEnd: params.tmCreateEnd as string | undefined,
      });

      if (result.needLogin) {
        return {
          content: [{ type: "text", text: result.error || "认证失败，请先运行 kylin_login 扫码登录。"  }],
          isError: true,
        };
      }

      if (!result.success) {
        return {
          content: [{ type: "text", text: `查询失败: ${result.error}` }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result.data, null, 2),
          },
        ],
      };
    }

    case "store_search": {
      const { storeName } = args as { storeName: string };
      const result = await searchStores(storeName);
      if (!result.success) {
        return { content: [{ type: "text", text: result.error || "查询失败" }], isError: true };
      }
      return { content: [{ type: "text", text: JSON.stringify(result.data, null, 2) }] };
    }

    case "store_detail": {
      const { storeCode, storeId } = args as { storeCode: string; storeId?: string };
      // Auto-detect: 6开头 → storeId, 4开头 → storeCode
      const input = storeCode || storeId || "";
      const actualCode = input.startsWith("4") ? input : "";
      const actualId = (storeId && !storeCode?.startsWith("6"))
        ? storeId
        : input.startsWith("6")
          ? input
          : "";
      const detailResult = await getStoreDetail(actualCode, actualId);
      if (detailResult.needLogin) {
        return { content: [{ type: "text", text: detailResult.error || "请先运行 kylin_login 扫码登录" }], isError: true };
      }
      if (!detailResult.success) {
        return { content: [{ type: "text", text: detailResult.error || "查询失败" }], isError: true };
      }
      return { content: [{ type: "text", text: JSON.stringify(detailResult.data, null, 2) }] };
    }

    case "track_apps": {
      const { keyword } = args as { keyword?: string };
      const apps = keyword ? searchTrackApps(keyword) : Object.keys(TRACK_APPS);
      const list = apps.map((a) => `- ${a}`).join("\n");
      return { content: [{ type: "text", text: keyword ? `搜索 "${keyword}" 匹配 ${apps.length} 个应用:\n${list}` : `Track 平台 31 个应用:\n${list}` }] };
    }

    case "track_auth_status": {
      const status = trackAuthStatus();
      if (!status.valid) {
        return { content: [{ type: "text", text: "Kylin 会话不存在或已过期。请先运行 kylin_login 扫码登录。" }] };
      }
      return {
        content: [{
          type: "text",
          text: `Track 认证有效\n- 登录时间: ${status.loginTime}\n- 过期时间: ${status.expiryTime}`,
        }],
      };
    }

    case "track_log_count": {
      const q = args as any;
      const appCheck = validateAndNormalizeApps(q.applicationNames);
      if (!appCheck.valid) {
        return { content: [{ type: "text", text: appCheck.error }], isError: true };
      }
      q.applicationNames = appCheck.apps;
      const countResult = await trackLogCount({
        applicationNames: q.applicationNames,
        level: q.level,
        currentDateTimeBegin: q.currentDateTimeBegin,
        currentDateTimeEnd: q.currentDateTimeEnd,
        message: q.message,
        traceId: q.traceId,
        ip: q.ip,
      });
      if (countResult.needLogin) {
        return { content: [{ type: "text", text: "Kylin 会话不存在或已过期。请先运行 kylin_login 扫码登录。" }], isError: true };
      }
      if (!countResult.success) {
        return { content: [{ type: "text", text: countResult.error || "查询失败" }], isError: true };
      }
      return {
        content: [{
          type: "text",
          text: `命中数: ${countResult.total}\n\n命中数 < 50 时建议调 track_search 查看详情。\n命中数 ≥ 50 时建议缩小条件（加 message/traceId/IP 或缩小时间范围）。`,
        }],
      };
    }

    case "track_search": {
      const q2 = args as any;
      const appCheck2 = validateAndNormalizeApps(q2.applicationNames);
      if (!appCheck2.valid) {
        return { content: [{ type: "text", text: appCheck2.error }], isError: true };
      }
      q2.applicationNames = appCheck2.apps;
      const searchResult = await trackSearch({
        applicationNames: q2.applicationNames,
        level: q2.level,
        currentDateTimeBegin: q2.currentDateTimeBegin,
        currentDateTimeEnd: q2.currentDateTimeEnd,
        message: q2.message,
        traceId: q2.traceId,
        ip: q2.ip,
        paging: { pageNum: q2.pageNum ?? 1, pageSize: Math.min(q2.pageSize ?? 10, 10) },
      });
      if (searchResult.needLogin) {
        return { content: [{ type: "text", text: "Kylin 会话不存在或已过期。请先运行 kylin_login 扫码登录。" }], isError: true };
      }
      if (!searchResult.success) {
        return { content: [{ type: "text", text: searchResult.error || "查询失败" }], isError: true };
      }
      return { content: [{ type: "text", text: JSON.stringify(searchResult.data, null, 2) }] };
    }

    case "order_query": {
      const { orderId, subOrderId } = args as { orderId: string; subOrderId?: string };

      if (!orderId) {
        return { content: [{ type: "text", text: "orderId 不能为空" }], isError: true };
      }

      const result = await queryOrder(orderId, subOrderId);
      if (result.needLogin) {
        return { content: [{ type: "text", text: result.error || "请先运行 kylin_login 扫码登录" }], isError: true };
      }
      if (!result.success) {
        return { content: [{ type: "text", text: result.error || "查询失败" }], isError: true };
      }
      return { content: [{ type: "text", text: JSON.stringify(result.data, null, 2) }] };
    }

    default:
      return {
        content: [{ type: "text", text: `未知工具: ${name}` }],
        isError: true,
      };
  }
});

const transport = new StdioServerTransport();
server.connect(transport).catch((err) => {
  console.error("MCP Server 启动失败:", err);
  process.exit(1);
});
