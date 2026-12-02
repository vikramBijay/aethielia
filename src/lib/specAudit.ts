import { SpecAuditResult, SpecDomain, StackPreset } from "./types";

const FRONTEND_VAGUE_WORDS = [
  "subtle",
  "clean",
  "modern",
  "nice",
  "sleek",
  "beautiful",
  "lighter shade",
  "darker shade",
];

const BACKEND_VAGUE_PHRASES = [
  "handle properly",
  "securely",
  "make it fast",
  "clean code",
  "robustly",
  "handle load",
];

const BACKEND_PRESETS: ReadonlySet<StackPreset> = new Set([
  "node-api",
  "python-api",
  "sql-db",
]);

function inferDomain(
  specText: string,
  stackPreset?: StackPreset,
  explicitDomain?: SpecDomain
): SpecDomain {
  if (explicitDomain === "backend" || explicitDomain === "frontend" || explicitDomain === "fullstack") {
    return explicitDomain;
  }
  if (stackPreset && BACKEND_PRESETS.has(stackPreset)) {
    return "backend";
  }
  const hasFrontendSignals = /(?:tailwind|classname|hover:|focus-visible:|\.tsx|\.jsx|<div|<nav|<table)/i.test(
    specText
  );
  const hasBackendSignals = /(?:endpoint|route handler|\b(?:GET|POST|PUT|PATCH|DELETE)\s+\/|http\s+[245]\d{2}|create table|foreign key|webhook|jwt|rate limit|transaction)/i.test(
    specText
  );
  if (hasBackendSignals && hasFrontendSignals) return "fullstack";
  if (hasBackendSignals) return "backend";
  return "frontend";
}

export function auditGeneratedSpec(
  specText: string,
  options: { stackPreset?: StackPreset; domain?: SpecDomain } = {}
): SpecAuditResult {
  const domain = inferDomain(specText, options.stackPreset, options.domain);
  const lower = specText.toLowerCase();

  const hasStructuredList = /(?:^|\n)\s*(?:1\.|\(1\)|-\s)/m.test(specText);

  if (domain === "backend") {
    const foundVague = BACKEND_VAGUE_PHRASES.filter((phrase) =>
      lower.includes(phrase)
    );

    const hasContractsOrSchema =
      /(?:\b(?:GET|POST|PUT|PATCH|DELETE)\s+\/|create table|alter table|schema|interface\s+\w+|type\s+\w+|pydantic|zod)/i.test(
        specText
      );

    const hasStatusOrConstraints =
      /(?:\b(?:200|201|204|400|401|403|404|409|422|429|500|502|503)\b|not null|unique|primary key|foreign key|references|index)/i.test(
        specText
      );

    const hasValidationOrSafety =
      /(?:validat|auth|jwt|session|hmac|signature|rate.?limit|idempoten|transaction|rollback|sanitize|timeout|retry)/i.test(
        specText
      );

    const checks = [
      {
        id: "no-vague",
        label: "No vague phrases",
        passed: foundVague.length === 0,
        detail:
          foundVague.length === 0
            ? "No hand-wavy backend instructions found."
            : `Found vague phrases: ${foundVague.join(", ")}`,
      },
      {
        id: "contracts-status",
        label: "Clear routes, schemas & codes",
        passed: hasContractsOrSchema && hasStatusOrConstraints,
        detail:
          hasContractsOrSchema && hasStatusOrConstraints
            ? "Includes explicit routes/schemas and HTTP status codes or DB constraints."
            : "Missing explicit routes/schemas or HTTP status codes/DB constraints.",
      },
      {
        id: "validation-safety",
        label: "Validation & error rules",
        passed: hasValidationOrSafety,
        detail: hasValidationOrSafety
          ? "Specifies concrete validation, auth, rate-limit, or transaction safeguards."
          : "Missing explicit validation, auth, or error/safety mechanisms.",
      },
      {
        id: "structured",
        label: "Step-by-step list",
        passed: hasStructuredList,
        detail: hasStructuredList
          ? "Written as a clean numbered or bulleted list."
          : "Written as one block without numbered steps.",
      },
    ];

    return {
      domain,
      passedCount: checks.filter((c) => c.passed).length,
      totalCount: checks.length,
      checks,
    };
  }

  const foundVague = FRONTEND_VAGUE_WORDS.filter((word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(lower);
  });

  const hasCustomPixelBreakpoint =
    /(?:max-width|min-width|<\s*\d+px|>\s*\d+px|\b\d{3,4}px\s+breakpoint)/i.test(specText);

  const hasExplicitFileOrMarkup =
    /(\.tsx|\.jsx|<[a-z]+[\s>]|use client|semantic)/i.test(specText);

  const hasTailwindClasses =
    /(?:flex|grid|bg-|text-|border-|px-|py-|rounded|hover:|focus-visible:|sm:|md:|lg:)/.test(
      specText
    );

  const checks = [
    {
      id: "no-vague",
      label: "No vague words",
      passed: foundVague.length === 0,
      detail:
        foundVague.length === 0
          ? "No unclear styling words found."
          : `Found vague words: ${foundVague.join(", ")}`,
    },
    {
      id: "std-breakpoints",
      label: "Standard screen sizes",
      passed: !hasCustomPixelBreakpoint,
      detail: !hasCustomPixelBreakpoint
        ? "Uses standard Tailwind screen sizes (sm, md, lg)."
        : "Contains custom pixel screen sizes.",
    },
    {
      id: "explicit-markup",
      label: "Clear tags & files",
      passed: hasExplicitFileOrMarkup && hasTailwindClasses,
      detail:
        hasExplicitFileOrMarkup && hasTailwindClasses
          ? "Names exact file type, HTML tags, and utility classes."
          : "Missing file type, HTML tags, or utility classes.",
    },
    {
      id: "structured",
      label: "Step-by-step list",
      passed: hasStructuredList,
      detail: hasStructuredList
        ? "Written as a clean numbered or bulleted list."
        : "Written as one block without numbered steps.",
    },
  ];

  return {
    domain,
    passedCount: checks.filter((c) => c.passed).length,
    totalCount: checks.length,
    checks,
  };
}
