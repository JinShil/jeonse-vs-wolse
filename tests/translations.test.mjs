import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chooseLanguage, translations } from "../translations.js";

test("Korean browser locales select Korean and all others select English", () => {
  for (const locale of ["ko", "ko-KR", "ko-KP", "KO-kr"]) {
    assert.equal(chooseLanguage(locale), "ko");
  }
  for (const locale of ["en-US", "fr-FR", "ja-JP", "kok-IN", "", undefined]) {
    assert.equal(chooseLanguage(locale), "en");
  }
});

test("both languages cover the same messages and every annotated element", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const pageKeys = [...html.matchAll(/\bdata-i18n="([^"]+)"/g)].map(([, key]) => key);

  assert.deepEqual(Object.keys(translations.ko).sort(), Object.keys(translations.en).sort());
  for (const [language, messages] of Object.entries(translations)) {
    for (const key of pageKeys) {
      assert.ok(messages[key]?.trim(), `Missing ${language} translation for ${key}`);
    }
  }
});
