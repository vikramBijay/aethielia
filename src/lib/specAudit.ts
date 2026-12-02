import { SpecAuditResult } from "./types";

const BANNED_VAGUE_WORDS = [
  "subtle",
  "clean",
  "modern",
  "nice",
  "sleek",
  "beautiful",
  "lighter shade",
  "darker shade",
];

export function auditGeneratedSpec(specText: string): SpecAuditResult {
  const lower = specText.toLowerCase();

  const foundVague = BANNED_VAGUE_WORDS.filter((word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(lower);
  });

  const hasCustomPixelBreakpoint =
    /(?:max-width|min-width|<\s*\d+px|>\s*\d+px|\b\d{3,4}px\s+breakpoint)/i.test(specText);

  const hasExplicitFileOrMarkup =
    /(\.tsx|\.jsx|<[a-z]+[\s>]|use client|semantic)/i.test(specText);

  const hasStructuredList =
    /(?:^|\n)\s*(?:1\.|\(1\)|-\s)/m.test(specText);

  const hasTailwindClasses =
    /(?:flex|grid|bg-|text-|border-|px-|py-|rounded|hover:|focus-visible:|sm:|md:|lg:)/.test(
      specText
    );

  const checks = [
    {
      id: "no-vague",
      label: "Zero Vague Adjectives",
      passed: foundVague.length === 0,
      detail:
        foundVague.length === 0
          ? "No ambiguous styling adjectives detected."
          : `Detected vague terms: ${foundVague.join(", ")}`,
    },
    {
      id: "std-breakpoints",
      label: "Standard Breakpoints",
      passed: !hasCustomPixelBreakpoint,
      detail: !hasCustomPixelBreakpoint
        ? "Uses standard responsive prefixes without ad-hoc pixel breakpoints."
        : "Contains raw pixel breakpoint threshold.",
    },
    {
      id: "explicit-markup",
      label: "Explicit Markup & Types",
      passed: hasExplicitFileOrMarkup && hasTailwindClasses,
      detail:
        hasExplicitFileOrMarkup && hasTailwindClasses
          ? "Includes explicit component/tag specs and concrete utility classes."
          : "Missing explicit file extension, HTML tag, or utility classes.",
    },
    {
      id: "structured",
      label: "Structured Requirements",
      passed: hasStructuredList,
      detail: hasStructuredList
        ? "Formatted as scannable numbered/bulleted implementation steps."
        : "Single-block prompt without numbered requirements.",
    },
  ];

  return {
    passedCount: checks.filter((c) => c.passed).length,
    totalCount: checks.length,
    checks,
  };
}
