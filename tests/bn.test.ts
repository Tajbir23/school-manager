import { describe, expect, it } from "vitest";
import { ageOn, bnDate, bnDigits, bnMonth, daysInMonth, enDigits, groupNumber, isISODate, monthRange, nameInitial, parseNumber, taka, takaInWords } from "@/lib/bn";

describe("Bangla number helpers", () => {
  it("converts digits both ways", () => {
    expect(bnDigits(1234567890)).toBe("১২৩৪৫৬৭৮৯০");
    expect(enDigits("১২৩abc৯")).toBe("123abc9");
  });

  it("parses numbers typed with Bangla digits and commas", () => {
    expect(parseNumber("১,২৫০")).toBe(1250);
    expect(parseNumber(" 99.5 ")).toBe(99.5);
    expect(parseNumber("")).toBeNaN();
    expect(parseNumber("১২ক")).toBeNaN();
    expect(parseNumber("-5")).toBe(-5);
    expect(parseNumber(7)).toBe(7);
  });

  it("groups numbers in the lakh/crore style", () => {
    expect(groupNumber(0)).toBe("0");
    expect(groupNumber(999)).toBe("999");
    expect(groupNumber(1000)).toBe("1,000");
    expect(groupNumber(123456)).toBe("1,23,456");
    expect(groupNumber(12345678)).toBe("1,23,45,678");
    expect(groupNumber(-1500)).toBe("-1,500");
    expect(groupNumber(1234.5, 2)).toBe("1,234.50");
  });

  it("formats money", () => {
    expect(taka(1500)).toBe("৳ ১,৫০০");
    expect(taka(1500.5)).toBe("৳ ১,৫০০.৫০");
    expect(taka(NaN)).toBe("৳ ০");
  });

  it("writes amounts in Bangla words", () => {
    expect(takaInWords(0)).toBe("শূন্য টাকা মাত্র");
    expect(takaInWords(5)).toBe("পাঁচ টাকা মাত্র");
    expect(takaInWords(100)).toBe("একশত টাকা মাত্র");
    expect(takaInWords(1500)).toBe("এক হাজার পাঁচশত টাকা মাত্র");
    expect(takaInWords(2575)).toBe("দুই হাজার পাঁচশত পঁচাত্তর টাকা মাত্র");
    expect(takaInWords(100000)).toBe("এক লক্ষ টাকা মাত্র");
    expect(takaInWords(12345678)).toBe("এক কোটি তেইশ লক্ষ পঁয়তাল্লিশ হাজার ছয়শত আটাত্তর টাকা মাত্র");
    expect(takaInWords(250.5)).toBe("দুইশত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র");
    expect(takaInWords(-1)).toBe("");
  });

  it("handles dates and months", () => {
    expect(isISODate("2026-02-29")).toBe(false);
    expect(isISODate("2028-02-29")).toBe(true);
    expect(bnDate("2026-03-05")).toBe("০৫/০৩/২০২৬");
    expect(bnDate("bad")).toBe("");
    expect(bnMonth("2026-12")).toBe("ডিসেম্বর ২০২৬");
    expect(bnMonth("2026-13")).toBe("");
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(monthRange("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
    expect(monthRange("2026-03", "2026-01")).toEqual([]);
    expect(ageOn("2015-06-10", "2026-06-09")).toBe(10);
    expect(ageOn("2015-06-10", "2026-06-10")).toBe(11);
  });
});

describe("nameInitial", () => {
  it("skips titles so people do not all get the same letter", () => {
    expect(nameInitial("মোঃ রফিকুল ইসলাম")).toBe("র");
    expect(nameInitial("মো: রফিকুল ইসলাম")).toBe("র");
    expect(nameInitial("মোসাঃ সালমা খাতুন")).toBe("সা");
    expect(nameInitial("ড. মুহাম্মদ ইউনূস")).toBe("ই");
    expect(nameInitial("Md. Karim")).toBe("K");
    expect(nameInitial("md karim")).toBe("K");
  });

  it("does not cut a title out of a real name", () => {
    expect(nameInitial("মিসবাহ উদ্দিন")).toBe("মি");
    expect(nameInitial("মোহাম্মদ")).toBe("মো");
    expect(nameInitial("Drew Smith")).toBe("D");
  });

  it("keeps vowel signs and conjuncts whole", () => {
    expect(nameInitial("শ্রাবণী দাস")).toBe("শ্রা");
    expect(nameInitial("ক্ষমা রায়")).toBe("ক্ষ");
    expect(nameInitial("  আয়েশা ")).toBe("আ");
    expect(nameInitial("")).toBe("?");
  });
});
