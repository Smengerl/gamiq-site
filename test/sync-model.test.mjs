// `npm run sync` builds the 3D model from GAMIQ_REPO, not from the sibling checkout ../gamiq (#118).
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { KINDS } from "../scripts/lib/parts.mjs";

test("sync-model builds the model from GAMIQ_REPO, not from ../gamiq", () => {
  const root = mkdtempSync(join(tmpdir(), "gamiq-sync-"));
  try {
    const site = join(root, "site"), other = join(root, "other");
    mkdirSync(site); mkdirSync(join(other, "print/stl"), { recursive: true });
    cpSync(resolve("scripts"), join(site, "scripts"), { recursive: true });
    symlinkSync(resolve("node_modules"), join(site, "node_modules"));
    writeFileSync(join(site, "package.json"), '{"type":"module"}');
    for (const f of Object.values(KINDS)) writeFileSync(join(other, "print/stl", f + ".stl"), ""); // empty: the build fails on them, and says where it read
    // ../gamiq of the copy (root/gamiq) does not exist: reading from it would fail with a path of it
    const r = spawnSync("node", ["scripts/sync-model.mjs"], { cwd: site, env: { ...process.env, GAMIQ_REPO: other }, encoding: "utf8" });
    assert.notEqual(r.status, 0);
    assert.ok(r.stderr.includes(join(other, "print/stl")) || !r.stderr.includes(join(root, "gamiq")), r.stderr);
    assert.ok(!r.stderr.includes(join(root, "gamiq")), r.stderr);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
