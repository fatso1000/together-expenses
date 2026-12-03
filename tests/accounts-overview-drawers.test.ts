/**
 * Source-text and SFC template compilation guard for `src/components/AccountsOverview.vue`.
 * Ensures the income log PrimeVue Drawer remains inside the Card `#content` slot,
 * compiles without template errors, and reuses the shared `IncomeLogList` component.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compileTemplate } from "vue/compiler-sfc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const accountsOverviewPath = path.resolve(
  __dirname,
  "../src/components/AccountsOverview.vue",
);

test("AccountsOverview.vue places the income log Drawer inside Card #content slot so PrimeVue Card renders it", () => {
  const source = fs.readFileSync(accountsOverviewPath, "utf-8");
  const templateMatch = source.match(/<template>([\s\S]*?)<\/template>\s*<script/);
  assert.ok(templateMatch, "AccountsOverview.vue must have a <template> block");

  const template = templateMatch[1];
  const contentSlotStart = template.indexOf("<template #content>");
  assert.notEqual(contentSlotStart, -1, "Card must define <template #content>");

  // Find the matching </template> for #content by tracking nested <template> tags
  let depth = 0;
  let contentSlotEnd = -1;
  const tagRegex = /<\/?template\b[^>]*>/g;
  tagRegex.lastIndex = contentSlotStart;
  for (let match = tagRegex.exec(template); match; match = tagRegex.exec(template)) {
    if (match[0].startsWith("</template")) {
      depth -= 1;
      if (depth === 0) {
        contentSlotEnd = match.index;
        break;
      }
    } else {
      depth += 1;
    }
  }
  assert.notEqual(contentSlotEnd, -1, "Card #content slot must have a closing </template>");

  const contentSlotMarkup = template.slice(contentSlotStart, contentSlotEnd);
  const manageDrawerIdx = contentSlotMarkup.indexOf('v-model:visible="showManageDepositsModal"');
  assert.notEqual(
    manageDrawerIdx,
    -1,
    "Income log Drawer must be inside Card <template #content>",
  );

  // Also ensure the template compiles cleanly without v-if/v-else pairing errors
  const compiled = compileTemplate({
    source: template,
    filename: accountsOverviewPath,
    id: "accounts-overview-test",
  });
  assert.equal(compiled.errors.length, 0, `Template compile errors: ${compiled.errors.join(", ")}`);

  // Accounts must reuse the shared Money Plan income log and form instead of its own copy.
  assert.ok(
    contentSlotMarkup.includes("<IncomeLogList"),
    "Income log Drawer must render the shared IncomeLogList component",
  );
});
