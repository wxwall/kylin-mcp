import { homedir } from "os";
import { join } from "path";
import { readFileSync, writeFileSync, unlinkSync, existsSync } from "fs";

const DEFAULT_PATH = join(homedir(), ".claude", "kylin-session.json");

export interface SessionCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "Strict" | "Lax" | "None";
}

export interface SessionData {
  cookies: SessionCookie[];
  savedAt: string;
}

export function readSession(filepath?: string): SessionData | null {
  const path = filepath || DEFAULT_PATH;
  if (!existsSync(path)) return null;
  const raw = readFileSync(path, "utf-8");
  return JSON.parse(raw);
}

export function writeSession(
  cookies: SessionCookie[],
  filepath?: string
): string {
  const path = filepath || DEFAULT_PATH;
  const data: SessionData = {
    cookies,
    savedAt: new Date().toISOString(),
  };
  writeFileSync(path, JSON.stringify(data, null, 2), "utf-8");
  return path;
}

export function clearSession(filepath?: string): void {
  const path = filepath || DEFAULT_PATH;
  if (existsSync(path)) unlinkSync(path);
}

export function getSessionPath(filepath?: string): string {
  return filepath || DEFAULT_PATH;
}
