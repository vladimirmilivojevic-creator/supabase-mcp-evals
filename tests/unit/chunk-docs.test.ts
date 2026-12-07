import { describe, expect, it } from "vitest";
import {
  chunkMarkdown,
  embeddingInput,
  estimateTokens,
  headingAnchor,
  toSeedSql,
} from "../../scripts/chunk-docs.ts";

const PAGE = `# Row Level Security

Intro paragraph.

## Enabling RLS

Run alter table.

## Roles that bypass RLS

The service_role role bypasses RLS.
`;

describe("chunkMarkdown", () => {
  const chunks = chunkMarkdown("rls", PAGE, "https://example.com/docs");

  it("makes one chunk per section plus the intro", () => {
    expect(chunks.map((c) => c.section)).toEqual(["Overview", "Enabling RLS", "Roles that bypass RLS"]);
    expect(chunks.every((c) => c.pageTitle === "Row Level Security")).toBe(true);
  });

  it("links each chunk to its section anchor", () => {
    expect(chunks[0].url).toBe("https://example.com/docs/rls.md");
    expect(chunks[2].url).toBe("https://example.com/docs/rls.md#roles-that-bypass-rls");
  });

  it("gives every chunk a stable checksum and a token estimate", () => {
    const again = chunkMarkdown("rls", PAGE.replace(/\n/g, "\r\n"), "https://example.com/docs");
    expect(again.map((c) => c.checksum)).toEqual(chunks.map((c) => c.checksum));
    expect(new Set(chunks.map((c) => c.checksum)).size).toBe(3);
    expect(chunks[1].tokenCount).toBe(estimateTokens("Run alter table."));
  });

  it("skips empty sections and requires a title", () => {
    expect(chunkMarkdown("x", "# T\n\n## Empty\n\n## Full\ntext", "u").map((c) => c.section)).toEqual([
      "Full",
    ]);
    expect(() => chunkMarkdown("x", "no title", "u")).toThrow(/missing/);
  });
});

describe("helpers", () => {
  it("builds GitHub-style anchors", () => {
    expect(headingAnchor("auth.uid() and performance")).toBe("authuid-and-performance");
  });

  it("adds title and section to the embedded text", () => {
    const [chunk] = chunkMarkdown("rls", PAGE, "u");
    expect(embeddingInput(chunk)).toBe("Row Level Security: Overview\n\nIntro paragraph.");
  });

  it("writes escaped SQL with vector literals", () => {
    const [chunk] = chunkMarkdown("p", "# It's\n\nDon't panic.", "u");
    const sql = toSeedSql([chunk], [[0.1234567, -1]]);
    expect(sql).toContain("'It''s'");
    expect(sql).toContain("'Don''t panic.'");
    expect(sql).toContain("'[0.123457,-1.000000]'");
    expect(sql).toContain("on conflict (checksum) do nothing;");
  });
});
