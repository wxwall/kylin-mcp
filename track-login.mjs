/**
 * Track 扫码登录脚本
 * 打开浏览器让用户扫码，成功后将 auth 保存到 track-auth.json
 */
import { chromium } from "playwright";
import { homedir } from "os";
import { join } from "path";
import { readFileSync, writeFileSync, existsSync } from "fs";

const TRACK_AUTH_PATH = join(homedir(), ".claude", "track-auth.json");
const KYLIN_SESSION_PATH = join(homedir(), ".claude", "kylin-session.json");

async function main() {
  console.error("[track-login] 正在打开浏览器进行 Track 登录...");

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();

  // 注入 Kylin session cookies (如果存在)
  if (existsSync(KYLIN_SESSION_PATH)) {
    const session = JSON.parse(readFileSync(KYLIN_SESSION_PATH, "utf-8"));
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
          sameSite: c.sameSite || "Lax",
        }))
      );
      console.error(`[track-login] 已注入 ${session.cookies.length} 个 Kylin cookies`);
    }
  }

  const page = await context.newPage();
  const loginUrl =
    "https://kylin.xsyxsc.com/oauth/login/page" +
    "?clientId=xsyx-middleware-tracking" +
    "&returnUrl=http%3A%2F%2Ftrack.xsyxsc.com%2FkylinLoginSuccessUrl" +
    "&scope=openid+profile+sso_admin+offline_access";

  console.error("[track-login] 正在打开 Kylin 登录页...");
  await page.goto(loginUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
  await page.waitForTimeout(2000);

  if (page.url().includes("kylin")) {
    console.error("\n[track-login] ============================================");
    console.error("[track-login] 请在打开的浏览器中使用企业微信扫码登录");
    console.error("[track-login] 等待扫码中（最长 120 秒）...");
    console.error("[track-login] ============================================\n");
    try {
      await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 120_000 });
    } catch {
      console.error("[track-login] 扫码超时");
      await browser.close();
      process.exit(1);
    }
    await page.waitForTimeout(2000);
  }

  // 捕获所有 cookies
  const allCookies = await context.cookies();
  const cookieString = allCookies.map((c) => `${c.name}=${c.value}`).join("; ");

  const auth = {
    cookieString,
    loginTime: Math.floor(Date.now() / 1000),
    expiryTime: Math.floor(Date.now() / 1000) + 82800,
  };

  writeFileSync(TRACK_AUTH_PATH, JSON.stringify(auth, null, 2), "utf-8");
  console.error(`[track-login] 登录成功! 已保存 ${allCookies.length} 个 cookies 到 ${TRACK_AUTH_PATH}`);

  await browser.close();
}

main().catch((err) => {
  console.error("[track-login] 登录失败:", err.message);
  process.exit(1);
});
