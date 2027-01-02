import { describe, expect, test } from "bun:test";
import { DEFAULT_HOME_QUERY, parseDefaultHome, readDefaultHome } from "../src/default-home.js";

const BRIEF = "priority=0 preferredOrder=0 match=0x108000 specificIndex=-1 isDefault=true";

describe("parseDefaultHome", () => {
  test.each([
    [`${BRIEF}\r\ncom.google.android.apps.nexuslauncher/.NexusLauncherActivity\r\n`, "com.google.android.apps.nexuslauncher"],
    ["app.lawnchair.play/app.lawnchair.LawnchairLauncher\n", "app.lawnchair.play"],
  ])("reads the package that answers HOME", (output, home) => {
    expect(parseDefaultHome(output)).toBe(home);
  });

  test.each([
    ["an empty reply", ""],
    ["no activity", "No activity found\n"],
    ["the chooser, shown when no default is set", `${BRIEF}\nandroid/com.android.internal.app.ResolverActivity\n`],
    ["the fallback home in Settings", `${BRIEF}\ncom.android.settings/.FallbackHome\n`],
    ["a package with no activity", "com.example.desktop\n"],
    ["text after the component", "com.example.desktop/.Main extra\n"],
  ])("gives no home for %s", (_what, output) => {
    expect(parseDefaultHome(output)).toBeNull();
  });
});

test.each([[null, "current"], [10, "10"]])("readDefaultHome asks for Android user %p", async (userId, user) => {
  const asked: string[] = [];
  const home = await readDefaultHome({
    channelShell: async (command) => {
      asked.push(command);
      return { answered: true, reply: { success: true, output: "com.example.desktop/.Main\n" } };
    },
  }, userId);
  expect(home).toBe("com.example.desktop");
  expect(asked.map((command) => DEFAULT_HOME_QUERY.exec(command)?.[1])).toEqual([user]);
});
