import type { DeviceDriver } from "./device-driver.js";

const TIMEOUT_MS = 2_000;
const COMPONENT = /^([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+)\/\.?[A-Za-z0-9_$]+(?:\.[A-Za-z0-9_$]+)*$/;

/** The one default-home query a driver has to allow. Group 1 is the Android user. */
export const DEFAULT_HOME_QUERY =
  /^cmd package resolve-activity --brief --user (current|\d+) -a android\.intent\.action\.MAIN -c android\.intent\.category\.HOME$/;

/** Settings holds a fallback home that answers before the first unlock; it is never the launcher. */
const FALLBACK_HOME = "com.android.settings";

export function parseDefaultHome(output: string): string | null {
  const last = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).at(-1) ?? "";
  const id = COMPONENT.exec(last)?.[1];
  return id && id !== FALLBACK_HOME ? id : null;
}

/** The package of this phone's default home app, or null when the phone gives no usable answer. Never rejects. */
export async function readDefaultHome(
  driver: Pick<DeviceDriver, "channelShell">,
  userId: number | null = null,
): Promise<string | null> {
  const command =
    `cmd package resolve-activity --brief --user ${userId ?? "current"} -a android.intent.action.MAIN -c android.intent.category.HOME`;
  const request = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), TIMEOUT_MS); });
  try {
    const outcome = await Promise.race([driver.channelShell(command, request.signal), late]);
    if (!outcome?.answered || outcome.reply.success !== true || typeof outcome.reply.output !== "string") return null;
    return parseDefaultHome(outcome.reply.output);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    request.abort();
  }
}
