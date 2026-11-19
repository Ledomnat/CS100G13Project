"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createServer } = require("./server");

async function startServer(dataFile) {
  const server = createServer({ dataFile });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

async function stopServer(server) {
  server.closeAllConnections();
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

test("validates exchange items, prevents duplicate IDs, hides storage, and persists data", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "portfolio-api-"));
  const dataFile = path.join(directory, "data", "portfolios.json");
  let running = await startServer(dataFile);

  try {
    let response = await fetch(`${running.baseUrl}/api/portfolios`);
    assert.deepEqual((await response.json()).portfolios, []);

    response = await fetch(`${running.baseUrl}/api/portfolios`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Portfolio",
        whatIEnjoy: "Drawing",
        whatIveTried: "Sketching",
        whatImCuriousAbout: "Animation"
      })
    });
    assert.equal(response.status, 201);
    const portfolio = (await response.json()).portfolio;

    const item = {
      id: "exchange-001",
      title: "Challenge Item",
      type: "Challenge",
      date: "2026-11-19",
      role: "Participant",
      description: "Completed a sample activity",
      skills: ["Design"],
      reflection: {
        whatIDid: "Made a sketch",
        whatILearned: "How to simplify shapes",
        challenge: "Choosing a composition",
        nextStep: "Try another layout"
      },
      evidence: ["https://example.com/evidence"],
      challengeId: "challenge-1",
      hostGroup: "Group A",
      category: "discover",
      schemaVersion: "1.0"
    };
    const itemUrl = `${running.baseUrl}/api/portfolios/${portfolio.id}/items`;
    response = await fetch(itemUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...item, evidence: ["not-a-url"] })
    });
    assert.equal(response.status, 400);

    response = await fetch(itemUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item)
    });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).portfolio.items[0].schemaVersion, "1.0");

    response = await fetch(itemUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item)
    });
    assert.equal(response.status, 409);

    response = await fetch(`${running.baseUrl}/data/portfolios.json`);
    assert.equal(response.status, 404);

    await stopServer(running.server);
    running = await startServer(dataFile);
    response = await fetch(`${running.baseUrl}/api/portfolios`);
    const persisted = (await response.json()).portfolios;
    assert.equal(persisted.length, 1);
    assert.equal(persisted[0].items[0].id, "exchange-001");
    assert.equal(persisted[0].items[0].challengeId, "challenge-1");
  } finally {
    if (running.server.listening) await stopServer(running.server);
    await fs.rm(directory, { recursive: true, force: true });
  }
});
