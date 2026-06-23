import { chromium } from "playwright";
import { homedir } from "os";
import { join } from "path";
import { readFileSync, writeFileSync, existsSync } from "fs";

const SESSION_PATH = join(homedir(), ".claude", "kylin-session.json");

async function main() {
  console.error("[kylin-login] 正在打开浏览器...");
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();

  // 注入已有 cookies
  if (existsSync(SESSION_PATH)) {
    const existing = JSON.parse(readFileSync(SESSION_PATH, "utf-8"));
    if (existing?.cookies?.length) {
      await context.addCookies(
        existing.cookies.map((c) => ({
          name: c.name, value: c.value, domain: c.domain, path: c.path,
          expires: c.expires, httpOnly: c.httpOnly, secure: c.secure,
          sameSite: c.sameSite || "Lax",
        }))
      );
      console.error(`[kylin-login] 注入 ${existing.cookies.length} 个已有 cookies`);
    }
  }

  const page = await context.newPage();

  // 1. 先打开 Kylin 首页，触发登录/确认会话
  await page.goto("https://kylin.xsyxsc.com", { waitUntil: "domcontentloaded", timeout: 15000 });
  await page.waitForTimeout(3000);

  if (page.url().includes("oauth/login")) {
    console.error("[kylin-login] 需要扫码登录（最长等待 120 秒）...");
    try {
      await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 120_000 });
      console.error("[kylin-login] 扫码登录成功");
    } catch {
      console.error("[kylin-login] 扫码超时");
      await browser.close();
      process.exit(1);
    }
    await page.waitForTimeout(3000);
  } else {
    console.error("[kylin-login] 会话有效，跳过扫码");
  }

  // 2. 再跳转到 Track 的 OAuth 授权页，获取 JWT tokens
  const oauthUrl =
    "https://kylin.xsyxsc.com/oauth/login/page" +
    "?clientId=xsyx-middleware-tracking" +
    "&returnUrl=http%3A%2F%2Ftrack.xsyxsc.com%2FkylinLoginSuccessUrl" +
    "&scope=openid+profile+sso_admin+offline_access";

  console.error("[kylin-login] 正在获取 JWT token...");
  await page.goto(oauthUrl, { waitUntil: "domcontentloaded", timeout: 15000 }).catch((e) => {
    console.error("[kylin-login] OAuth 跳转:", e.message.substring(0, 60));
  });
  await page.waitForTimeout(5000);

  // 如果页面还在 Kylin 域（跳转中），等待完成
  if (page.url().includes("kylin") && !page.url().includes("kylinLoginSuccessUrl")) {
    console.error("[kylin-login] 等待 OAuth 授权跳转完成...");
    try {
      await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30_000 });
    } catch {
      // 超时没关系，继续取已有 cookies
    }
    await page.waitForTimeout(3000);
  }

  // 3. 捕获所有 cookies
  const raw = await context.cookies();
  const relevant = raw.filter(
    (c) => c.domain.includes("kylin") || c.domain.includes("xsyxsc") || c.domain.includes("work.weixin.qq.com")
  );

  const session = {
    cookies: relevant.map((c) => ({
      name: c.name, value: c.value, domain: c.domain, path: c.path,
      expires: c.expires, httpOnly: c.httpOnly, secure: c.secure,
      sameSite: c.sameSite || "Lax",
    })),
    savedAt: new Date().toISOString(),
  };

  writeFileSync(SESSION_PATH, JSON.stringify(session, null, 2), "utf-8");

  // 同步保存 JWT 到 track-auth.json 以便聚合脚本直接使用
  const hasJwt = relevant.some((c) => c.name === "Authorization" || c.name === "id_token");
  if (hasJwt) {
    const TRACK_AUTH_PATH = join(homedir(), ".claude", "track-auth.json");
    const cookieString = relevant.map((c) => `${c.name}=${c.value}`).join("; ");
    writeFileSync(TRACK_AUTH_PATH, JSON.stringify({
      cookieString,
      loginTime: Math.floor(Date.now() / 1000),
      expiryTime: Math.floor(Date.now() / 1000) + 82800,
    }, null, 2), "utf-8");
    console.error(`[kylin-login] JWT 已同步保存到 track-auth.json`);
  }

  await browser.close();

  const names = relevant.map((c) => c.name).join(", ");
  console.error(`[kylin-login] 完成！${relevant.length} 个 cookies${hasJwt ? "（含 JWT token）" : "（不含 JWT）"}: ${names}`);
}

main().catch((err) => {
  console.error("[kylin-login] 失败:", err.message);
  process.exit(1);
});
