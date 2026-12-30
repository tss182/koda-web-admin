import { describe, expect, test } from "bun:test";
import { cn } from "../cn";
import { formatBytes, formatCurrencyIDR } from "../format";
import { statusVariant } from "../../components/ui/Badge";

describe("cn", () => {
  test("merges conflicting Tailwind padding and color utilities", () => {
    expect(cn("px-2 py-1 bg-white", "px-4 bg-primary")).toBe("py-1 px-4 bg-primary");
  });

  test("ignores falsy values", () => {
    expect(cn("text-sm", false && "hidden", undefined, null, "font-medium")).toBe(
      "text-sm font-medium",
    );
  });
});

describe("formatBytes", () => {
  test("formats byte values accurately", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(null)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1024 * 1024 * 2.5)).toBe("2.5 MB");
  });
});

describe("formatCurrencyIDR", () => {
  test("handles missing amounts", () => {
    expect(formatCurrencyIDR(null)).toBe("Rp 0");
    expect(formatCurrencyIDR(undefined)).toBe("Rp 0");
  });

  test("formats positive IDR amounts", () => {
    const out = formatCurrencyIDR(150000);
    expect(out).toContain("150.000");
  });
});

describe("statusVariant", () => {
  test("maps known statuses to semantic variants", () => {
    expect(statusVariant("approved")).toBe("emerald");
    expect(statusVariant("PAID")).toBe("emerald");
    expect(statusVariant("pending")).toBe("amber");
    expect(statusVariant("failed")).toBe("rose");
    expect(statusVariant("free")).toBe("slate");
    expect(statusVariant("unknown")).toBe("blue");
  });
});
