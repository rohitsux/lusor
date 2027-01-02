import { describe, expect, test } from "bun:test";
import { formatElements } from "@lusor/format";
import { parseTree } from "../src/element-ids.js";

describe("parseTree", () => {
  test("decodes json escaped android text in default verbosity", () => {
    const nodes = [
      {
        stable_id: "n1",
        class_name: "android.widget.TextView",
        resource_id: "com.app:id/subtitle",
        text: "Battery\n85%",
        content_desc: null,
        bounds: { left: 40, top: 300, right: 400, bottom: 380 },
        depth: 0,
        visibility_pct: 100,
        flags: { clickable: false, focusable: false, checkable: false, scrollable: false, long_clickable: false, focused: false, enabled: true },
      },
      {
        stable_id: "n2",
        class_name: "android.widget.Button",
        resource_id: "com.app:id/allow",
        text: 'Allow "Maps"',
        content_desc: null,
        bounds: { left: 100, top: 900, right: 500, bottom: 980 },
        depth: 0,
        visibility_pct: 100,
        flags: { clickable: true, focusable: true, checkable: false, scrollable: false, long_clickable: false, focused: false, enabled: true },
      },
      {
        stable_id: "n3",
        class_name: "android.widget.TextView",
        resource_id: "com.app:id/path",
        text: "C:\\temp\\file",
        content_desc: null,
        bounds: { left: 0, top: 200, right: 200, bottom: 240 },
        depth: 0,
        visibility_pct: 100,
        flags: { clickable: false, focusable: false, checkable: false, scrollable: false, long_clickable: false, focused: false, enabled: true },
      },
    ];

    const formatted = formatElements(nodes).elements;
    const parsed = parseTree(formatted).nodes;
    expect(parsed.map((n) => n.text)).toEqual(["Battery\n85%", 'Allow "Maps"', "C:\\temp\\file"]);
  });

  test("decodes json escaped android text in full verbosity", () => {
    const nodes = [
      {
        stable_id: "n1",
        class_name: "android.widget.TextView",
        resource_id: "com.app:id/title",
        text: 'Line 1\n"Hi"',
        content_desc: null,
        bounds: { left: 0, top: 0, right: 100, bottom: 40 },
        depth: 0,
        visibility_pct: 100,
        flags: { clickable: false, focusable: false, checkable: false, scrollable: false, long_clickable: false, focused: false, enabled: true },
      },
    ];

    const formatted = formatElements(nodes, { verbosity: "full" }).elements;
    const parsed = parseTree(formatted).nodes;
    expect(parsed[0]?.text).toBe('Line 1\n"Hi"');
  });

  test("keeps malformed escaped text as fallback", () => {
    const tree = '<TextView id="bad" /> "bad \\x escape"  [0,0][100,40]';
    const parsed = parseTree(tree).nodes;
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.text).toBe("bad \\x escape");
  });
});
