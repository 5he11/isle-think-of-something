import { z } from "zod";
import story from "./prompts.story.json";
import opinion from "./prompts.opinion.json";
import description from "./prompts.description.json";

// A conservative screen supports, but cannot replace, a parent's review.
export const pressureWords =
  /\b(best|worst|fail(ed|ure)?|too slow|faster|beat|not enough|perfect|master(ed)?|level up|genius|cleverest|advanced|behind|poor|excellent|gifted|deficient|levelled up|streak|score|win|winner|race|leaderboard|points|one point|\d+ point|deadline|unlock|earn(ed)?|only \w+ (ideas?|rounds?)|seconds? left|moved up|dropped down|keep playing|come back tomorrow|can you get \d+|great job getting|deserve|needed fewer clues|clever|almost unlocked)\b/i;
const harmWords =
  /\b(harm(s|ed|ful)?|death|die[ds]?|dead|dying|kill\w*|injur\w*|hurt\w*|bull(y\w*|ied|ies)|fear\w*|scary|scared|fright\w*|danger\w*|unsafe|risk\w*|sad(ness)?|conflict\w*|fight\w*|attack\w*|lost|loss|los(e|ing)|afraid|accident\w*|argue\w*|argument\w*|war|sick\w*|threat\w*|violence|angry|hate\w*|terrifi\w*|worr\w*|panic\w*|punish\w*|weapon\w*|stole\w*|steal\w*|cry(ing)?|blood|emergency|disaster\w*)\b/i;
const forcedSelf =
  /\b(imagine (that )?you|pretend (that )?you|your own|happened to you|a time you|when you were|you must|write about yourself)\b/i;
const label = z.string().trim().min(1).max(80);
function safeWords(s: string) {
  const normal = s.normalize("NFKC").replace(/\s+/g, " ").trim();
  return (
    !!normal &&
    !pressureWords.test(normal) &&
    !harmWords.test(normal) &&
    !forcedSelf.test(normal) &&
    !/[\p{Cc}\p{Cf}]/u.test(s)
  );
}
export const promptSchema = z
  .object({
    prompt_id: z.string().regex(/^[a-zA-Z0-9][\w-]{0,99}$/),
    prompt_version: z.string().regex(/^\d+\.\d+\.\d+$/),
    genre: z.enum(["story", "opinion", "description"]),
    mode_compatibility: z
      .array(z.enum(["idea_basket", "context_bridge", "change_lab"]))
      .min(1)
      .max(3),
    prompt_text: z
      .string()
      .min(1)
      .max(360)
      .refine(safeWords, "Please check this wording for safety, pressure or a required personal experience."),
    age_band: z.literal("7-9"),
    emotional_valence: z.enum(["neutral", "positive"]),
    contains_harm: z.literal(false),
    contains_death: z.literal(false),
    contains_bullying: z.literal(false),
    contains_injury: z.literal(false),
    contains_fear: z.literal(false),
    contains_loss: z.literal(false),
    first_person_requirement: z.literal(false),
    hypothetical_distance_default: z.enum([
      "real_self",
      "possible_self",
      "third_person_character",
      "far_fictional",
      "not_applicable",
    ]),
    knowledge_requirement: z.enum(["everyday", "specialist", "imaginative"]),
    safe_for_default_bank: z.literal(true),
    tags: z.array(label.refine(safeWords)).min(1).max(16),
    author_source: label,
    review_status: z.enum(["approved", "pending", "disabled"]),
    training_or_probe: z.enum(["training", "measured", "transfer_probe"]),
  })
  .strict()
  .refine(
    (p) => p.genre === "story" || p.mode_compatibility.every((m) => m === "idea_basket"),
    "Story modes require a story.",
  );
export type Prompt = z.infer<typeof promptSchema>;

export function isSafePrompt(value: unknown): value is Prompt {
  const result = promptSchema.safeParse(value);
  return result.success && result.data.review_status === "approved";
}

export const bank = z.array(promptSchema).parse([...story, ...opinion, ...description]);

export function approvedPrompts(reviewed: boolean, extra: Prompt[] = []): Prompt[] {
  const reviewedBank: Prompt[] = reviewed ? bank.map((p) => ({ ...p, review_status: "approved" })) : [];
  return [...reviewedBank, ...extra.filter(isSafePrompt)];
}

export { availablePrompts } from "./available"
