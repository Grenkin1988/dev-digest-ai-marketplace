import { test } from "node:test";
import assert from "node:assert/strict";
import { createSearch } from "../src/search.ts";

const entry = (name, description, keywords = []) => ({
  id: name, kind: "skill", name, displayName: name, description, keywords, plugin: "p", bodyText: "",
});

const search = createSearch([
  entry("refactor", "Refactor React components", ["react"]),
  entry("commit-helper", "Write git commit messages", ["git"]),
]);
const ids = (query) => search(query).map((h) => h.entry.id);

test("understands a natural-language request and typos", () => {
  assert.deepEqual(ids("I need a skill for refactoring React"), ["refactor"]);
  assert.deepEqual(ids("comit mesage"), ["commit-helper"]);
});

test("empty query lists everything and nonsense matches nothing", () => {
  assert.equal(ids("").length, 2);
  assert.deepEqual(ids("kubernetes"), []);
});
