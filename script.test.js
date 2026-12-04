const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

test("polling bypasses cached responses and displays new donations and totals", async () => {
    const elements = new Map();
    for (const id of ["ticker", "goalText", "progressFill", "overlay", "donationPopup", "popupBody", "popupIncentive"]) {
        elements.set(id, {
            textContent: "",
            style: {},
            classList: { add() {}, remove() {} }
        });
    }

    let donations = [{ donationID: "old", displayName: "First", amount: 10, createdDateUTC: "2026-01-01" }];
    let participant = { sumDonations: 10, fundraisingGoal: 100 };
    const cached = new Map();
    const requests = [];
    let poll;

    const context = {
        window: { location: { hostname: "example.com", protocol: "https:" } },
        document: { getElementById: id => elements.get(id) },
        fetch: async (url, options) => {
            requests.push({ url, options });
            if (options?.cache !== "no-store" && cached.has(url)) {
                return { ok: true, json: async () => structuredClone(cached.get(url)) };
            }
            const data = url.endsWith("/donations") ? donations : participant;
            cached.set(url, structuredClone(data));
            return { ok: true, json: async () => structuredClone(data) };
        },
        setInterval: callback => { poll = callback; },
        setTimeout() {},
        console
    };

    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "script.js"), "utf8"), context);
    await new Promise(resolve => setImmediate(resolve));
    assert.match(elements.get("ticker").textContent, /First \$10\.00/);
    assert.equal(elements.get("popupBody").textContent, "");

    donations = [...donations, { donationID: "new", displayName: "Second", amount: 25, createdDateUTC: "2026-01-02" }];
    participant = { sumDonations: 35, fundraisingGoal: 100 };
    await poll();

    assert.match(elements.get("ticker").textContent, /Second \$25\.00/);
    assert.equal(elements.get("goalText").textContent, "$35.00 / $100.00 (35%)");
    assert.equal(elements.get("progressFill").style.width, "35%");
    assert.equal(elements.get("popupBody").textContent, "Second donated $25.00");
    assert.equal(requests.length, 4);
    assert.ok(requests.every(request => request.options?.cache === "no-store"));
});
