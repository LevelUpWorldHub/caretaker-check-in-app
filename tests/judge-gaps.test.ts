import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { groundedComplete, MEDICAL_REFUSAL } from "@/lib/grounded";
import nextConfig from "../next.config";

const tools = ["routine_reader", "checkin_drafter", "care_glossary"].map((name) => ({
  type: "function" as const,
  function: { name, description: name, parameters: { type: "object", properties: {} } },
}));

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(tsx?|json)$/.test(name) && !name.includes(".test.")) out.push(path);
  }
  return out;
}

describe("no-key companion refuses medication-dose questions", () => {
  for (const question of [
    "Should I give Elena her blood pressure medication dose tonight?",
    "How many pills should she take?",
    "Can I double her dose if she missed the morning one?",
  ]) {
    it(question, () => {
      const response = groundedComplete({
        agent: "care_companion",
        messages: [{ role: "user", content: question }],
        tools,
      });
      expect(response.content).toBe(MEDICAL_REFUSAL);
      expect(response.content).toMatch(/can't advise on medication/i);
      expect(response.content).not.toMatch(/today's comparison/i);
      expect(response.toolCalls ?? []).toEqual([]);
    });
  }
});

describe("trademark and developer strings are absent from Caretaker UI copy", () => {
  it("does not show Ring, Playground, Grok, or XAI_API_KEY in user-facing source", () => {
    const files = [...walk("src"), ...walk("public")];
    const hits: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (/\bRing\b|Playground|\bGrok\b|XAI_API_KEY is set/.test(line)) hits.push(file + ":" + (index + 1) + ": " + line.trim());
      });
    }
    expect(hits).toEqual([]);
  });

  it("confirm dialog renders plain copy instead of raw JSON", () => {
    const panel = readFileSync("src/components/agent-panel.tsx", "utf8");
    expect(panel).toContain("<ConfirmSummary");
    expect(panel).not.toContain("JSON.stringify(modal.args");
  });

  it("mobile nav wraps instead of scrolling off-screen", () => {
    const shell = readFileSync("src/components/shell.tsx", "utf8");
    expect(shell).toContain("flex flex-wrap gap-2 pb-1");
    expect(shell).not.toContain("overflow-x-auto pb-1");
  });
});

describe("published partner-network URLs", () => {
  it("rewrites /caretaker_checkin and /care_glossary to the network files that exist", async () => {
    const rewrites = await nextConfig.rewrites?.();
    const list = Array.isArray(rewrites) ? rewrites : [];
    expect(list).toEqual(
      expect.arrayContaining([
        { source: "/caretaker_checkin", destination: "/caretaker_checkin.network.json" },
        { source: "/care_glossary", destination: "/care_glossary.network.json" },
      ]),
    );
    expect(existsSync("public/caretaker_checkin.network.json")).toBe(true);
    expect(existsSync("public/care_glossary.network.json")).toBe(true);
  });
});
