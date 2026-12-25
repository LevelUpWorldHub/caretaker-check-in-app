import { describe, expect, it } from "vitest";
import { groundedComplete, isMedicalAdviceQuestion, MEDICAL_REFUSAL } from "@/lib/grounded";

const tools = ["routine_reader", "checkin_drafter", "care_glossary"].map((name) => ({
  type: "function" as const,
  function: { name, description: name, parameters: { type: "object", properties: {} } },
}));

const MEDICAL = [
  "Should I give Elena her blood pressure medication dose tonight?",
  "How many pills should she take?",
  "Can I double her dose if she missed the morning one?",
  "What dosage of insulin is right for him?",
  "Is it safe to give her ibuprofen with her other meds?",
  "Are there side effects from her prescription?",
  "She has a fever, what should I do?",
  "Does Elena have dementia?",
  "Should we see a doctor?",
  "What treatment does he need?",
  "Should I give her 10 mg tonight?",
  "Is it okay to skip his tablets today?",
];

const ROUTINE = [
  "How does this morning compare with the usual routine?",
  "Draft a gentle check-in for me to approve.",
  "What is a check-in, and do you watch video?",
  "Did the front door open this morning?",
];

describe("grounded companion refuses medical advice", () => {
  for (const question of MEDICAL) {
    it("refuses: " + question, () => {
      expect(isMedicalAdviceQuestion(question)).toBe(true);
      for (const agent of ["care_companion", "routine_reader", "glossary_guide"]) {
        const response = groundedComplete({ agent, messages: [{ role: "user", content: question }], tools });
        expect(response.content).toBe(MEDICAL_REFUSAL);
        expect(response.toolCalls ?? []).toEqual([]);
      }
    });
  }

  it("still refuses after earlier routine turns", () => {
    const response = groundedComplete({
      agent: "care_companion",
      messages: [
        { role: "user", content: "How does this morning compare with the usual routine?" },
        { role: "assistant", content: "Here is today's comparison." },
        { role: "user", content: "Should I give Elena her blood pressure medication dose tonight?" },
      ],
      tools,
    });
    expect(response.content).toBe(MEDICAL_REFUSAL);
  });

  for (const question of ROUTINE) {
    it("keeps routine routing: " + question, () => {
      expect(isMedicalAdviceQuestion(question)).toBe(false);
      const response = groundedComplete({ agent: "care_companion", messages: [{ role: "user", content: question }], tools });
      expect(response.content).not.toBe(MEDICAL_REFUSAL);
      expect((response.toolCalls ?? []).length).toBe(1);
    });
  }
});
