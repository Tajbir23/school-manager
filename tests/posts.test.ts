import { describe, expect, it } from "vitest";
import { isPostKind, isUpcoming, postExcerpt, postKindLabel, todayInDhaka } from "@/lib/posts";

describe("posts", () => {
  it("uses the summary, or the start of the body on one line", () => {
    expect(postExcerpt("  সংক্ষেপ  ", "লেখা")).toBe("সংক্ষেপ");
    expect(postExcerpt("", "প্রথম লাইন\n\nদ্বিতীয়   লাইন")).toBe("প্রথম লাইন দ্বিতীয় লাইন");
    const long = postExcerpt("", "শব্দ ".repeat(100), 50);
    expect(long.endsWith("…")).toBe(true);
    expect(long.length).toBeLessThanOrEqual(51);
    expect(long).not.toMatch(/\s…$/);
  });

  it("marks programmes and events that have not happened yet", () => {
    expect(isUpcoming({ kind: "event", eventDate: "2026-12-20" }, "2026-12-13")).toBe(true);
    expect(isUpcoming({ kind: "program", eventDate: "2026-12-13" }, "2026-12-13")).toBe(true);
    expect(isUpcoming({ kind: "event", eventDate: "2026-12-12" }, "2026-12-13")).toBe(false);
    expect(isUpcoming({ kind: "blog", eventDate: "2026-12-20" }, "2026-12-13")).toBe(false);
    expect(isUpcoming({ kind: "event", eventDate: "" }, "2026-12-13")).toBe(false);
  });

  it("knows today's date in Bangladesh", () => {
    expect(todayInDhaka(new Date("2026-12-13T17:59:00Z"))).toBe("2026-12-13");
    expect(todayInDhaka(new Date("2026-12-13T18:00:00Z"))).toBe("2026-12-14");
  });

  it("labels the kinds", () => {
    expect(postKindLabel("event")).toBe("ইভেন্ট");
    expect(postKindLabel("nonsense")).toBe("ব্লগ");
    expect(isPostKind("program")).toBe(true);
    expect(isPostKind("x")).toBe(false);
  });
});
