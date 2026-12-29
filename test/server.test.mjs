import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  assertSafeDirName,
  createSkillManagerServer,
  parseFrontmatter,
} from "../server.mjs";

function makeFixtureHome() {
  const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "skill-manager-test-"));

  const writeSkill = (relDir, name, description, extraScripts = []) => {
    const dir = path.join(homeDir, relDir);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "SKILL.md"),
      `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n\nBody content for ${name}.\n`,
      "utf8",
    );
    if (extraScripts.length > 0) {
      const scriptsDir = path.join(dir, "scripts");
      fs.mkdirSync(scriptsDir, { recursive: true });
      for (const script of extraScripts) {
        fs.writeFileSync(path.join(scriptsDir, script), "// script\n", "utf8");
      }
    }
  };

  writeSkill(
    path.join(".gemini", "config", "skills", "alpha-skill"),
    "alpha-skill",
    "First enabled gemini skill",
    ["run.mjs"],
  );
  writeSkill(
    path.join(".gemini", "config", "skills-disabled", "beta-skill"),
    "beta-skill",
    "Disabled gemini skill",
  );
  writeSkill(
    path.join(".agents", "skills", "gamma-skill"),
    "gamma-skill",
    "Enabled agents skill",
  );

  return homeDir;
}

async function createTestClient(homeDir, appHtmlPath) {
  const server = createSkillManagerServer({ homeDir, appHtmlPath });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return {
    client,
    server,
    async close() {
      await client.close();
      await server.close();
    },
  };
}

test("parseFrontmatter extracts single-line and multi-line fields", () => {
  const single = parseFrontmatter(
    '---\nname: "demo"\ndescription: "hello world"\n---\nbody',
  );
  assert.deepEqual(single, { name: "demo", description: "hello world" });

  const multi = parseFrontmatter(
    "---\nname: multi\ndescription: >\n  line one\n  line two\n---\nbody",
  );
  assert.deepEqual(multi, { name: "multi", description: "line one line two" });
});

test("assertSafeDirName rejects path traversal and invalid characters", () => {
  assert.doesNotThrow(() => assertSafeDirName("valid-skill_1"));
  for (const bad of ["", "  ", ".", "..", "../evil", "a/b", "a\\b", "bad:name"]) {
    assert.throws(() => assertSafeDirName(bad));
  }
});

test("all 5 tools declare explicit boolean MCP annotations", async () => {
  const homeDir = makeFixtureHome();
  const { client, close } = await createTestClient(homeDir);
  try {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 5);

    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    const expected = {
      open_skill_manager: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      toggle_skill: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      app_list_skills: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      app_batch_toggle: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      app_read_skill: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    };

    for (const [toolName, hints] of Object.entries(expected)) {
      const tool = byName[toolName];
      assert.ok(tool, `Expected tool ${toolName} to be registered`);
      assert.ok(tool.annotations, `Expected annotations on ${toolName}`);
      for (const [k, v] of Object.entries(hints)) {
        assert.strictEqual(
          tool.annotations[k],
          v,
          `${toolName}.annotations.${k} should be ${v}`,
        );
      }
    }
  } finally {
    await close();
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test("open_skill_manager, app_list_skills, and app_read_skill inspect skills accurately", async () => {
  const homeDir = makeFixtureHome();
  const { client, close } = await createTestClient(homeDir);
  try {
    const opened = await client.callTool({
      name: "open_skill_manager",
      arguments: { scope: "all" },
    });
    assert.equal(opened.structuredContent.total, 3);
    assert.equal(opened.structuredContent.enabledCount, 2);
    assert.equal(opened.structuredContent.initialScope, "all");

    const listed = await client.callTool({
      name: "app_list_skills",
      arguments: {},
    });
    const alpha = listed.structuredContent.skills.find(
      (s) => s.dirName === "alpha-skill",
    );
    assert.equal(alpha.enabled, true);
    assert.equal(alpha.scriptCount, 1);

    const doc = await client.callTool({
      name: "app_read_skill",
      arguments: { scope: "gemini", name: "beta-skill" },
    });
    assert.equal(doc.structuredContent.dirName, "beta-skill");
    assert.match(doc.structuredContent.content, /Body content for beta-skill/);
  } finally {
    await close();
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test("toggle_skill and app_batch_toggle move skill directories safely and protect against collisions", async () => {
  const homeDir = makeFixtureHome();
  const { client, close } = await createTestClient(homeDir);
  try {
    // Disable alpha-skill
    const disableRes = await client.callTool({
      name: "toggle_skill",
      arguments: { scope: "gemini", name: "alpha-skill", enabled: false },
    });
    assert.equal(disableRes.structuredContent.changed, true);
    assert.equal(
      fs.existsSync(
        path.join(homeDir, ".gemini", "config", "skills", "alpha-skill"),
      ),
      false,
    );
    assert.equal(
      fs.existsSync(
        path.join(
          homeDir,
          ".gemini",
          "config",
          "skills-disabled",
          "alpha-skill",
          "SKILL.md",
        ),
      ),
      true,
    );

    // Calling disable again is idempotent (changed: false)
    const repeatRes = await client.callTool({
      name: "toggle_skill",
      arguments: { scope: "gemini", name: "alpha-skill", enabled: false },
    });
    assert.equal(repeatRes.structuredContent.changed, false);

    // Batch enable all gemini skills
    const batchOn = await client.callTool({
      name: "app_batch_toggle",
      arguments: { scope: "gemini", enabled: true },
    });
    assert.equal(batchOn.structuredContent.errors.length, 0);
    const geminiScope = batchOn.structuredContent.scopes.find(
      (s) => s.id === "gemini",
    );
    assert.equal(geminiScope.enabledCount, 2);

    // Batch disable all scopes
    const batchOffAll = await client.callTool({
      name: "app_batch_toggle",
      arguments: { scope: "all", enabled: false },
    });
    assert.equal(batchOffAll.structuredContent.enabledCount, 0);

    // Path traversal is rejected
    const badPath = await client.callTool({
      name: "toggle_skill",
      arguments: { scope: "gemini", name: "../escape", enabled: true },
    });
    assert.equal(badPath.isError, true);
  } finally {
    await close();
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test("UI resource auto-builds app.html when missing", async () => {
  const homeDir = makeFixtureHome();
  const customHtmlPath = path.join(homeDir, "dist", "app.html");
  const { client, close } = await createTestClient(homeDir, customHtmlPath);
  try {
    assert.equal(fs.existsSync(customHtmlPath), false);
    const res = await client.readResource({ uri: "ui://skill-manager/app.html" });
    assert.equal(res.contents.length, 1);
    assert.match(res.contents[0].text, /<!doctype html>/i);
    assert.equal(fs.existsSync(customHtmlPath), true);
  } finally {
    await close();
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});
