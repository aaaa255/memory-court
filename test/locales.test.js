import assert from "node:assert/strict";
import test from "node:test";
import { ERROR_LABEL } from "../src/engine/index.js";
import { locales } from "../src/ui/locales/index.js";

const placeholders = text => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

test("every registered language has English's keys, nonempty, with the same placeholders", () => {
  for (const [id, dictionary] of Object.entries(locales)) {
    assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(locales.en).sort(), id);
    for (const [key, text] of Object.entries(locales.en)) {
      assert.ok(dictionary[key].trim().length, `${key} (${id})`);
      assert.deepEqual(placeholders(dictionary[key]), placeholders(text), `${key} (${id})`);
    }
    // The header names each language in itself and marks the page with this tag.
    assert.deepEqual(Intl.getCanonicalLocales(dictionary.languageTag), [dictionary.languageTag], id);
  }
});

test("each engine error has a name and a plain-language explanation", () => {
  for (const error of Object.values(ERROR_LABEL)) {
    for (const field of ["name", "detail"]) assert.ok(locales.en["error." + error + "." + field]);
  }
});
