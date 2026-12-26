import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import ts from "typescript";
import badges from "./badges.json";
import cosmetics from "./cosmetics.json";
import milestones from "./milestones.json";
import { pressureWords } from "./prompts";

// Scan literals and JSX, including alternative text, inaccessible states, and
// fallbacks. No fixture, saved record or child-supplied wording enters this check.
it("T55 T61: scan child copy, accessible names and adventure titles", () => {
  const files = [
    "App.tsx",
    "Harbour.tsx",
    "IslandArt.tsx",
    ...readdirSync("src/child")
      .filter((name) => !name.includes(".test.") && /\.tsx?$/.test(name))
      .map((name) => "child/" + name),
  ];
  const warnings: string[] = [];
  for (const name of files) {
    const source = ts.createSourceFile(name, readFileSync("src/" + name, "utf8"), ts.ScriptTarget.Latest);
    function visit(node: ts.Node) {
      if (
        ts.isJsxText(node) ||
        ts.isStringLiteralLike(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateTail(node)
      ) {
        const label = node.text.replace(/\s+/g, " ").trim();
        // Parent Mode PIN button.
        if (!(name === "App.tsx" && label === "Unlock") && pressureWords.test(label))
          warnings.push(name + " " + label);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  const titles = [
    ...badges.badges.map((b) => b.title),
    ...milestones.milestones.map((m) => m.name),
    ...cosmetics.pools.flatMap((p) => [p.name, ...p.options.map((o) => o.name)]),
  ];
  expect([...warnings, ...titles.filter((t) => pressureWords.test(t))]).toEqual([]);
});
