// Run with:  node tests/concession-core.test.js
// Checks the concession calculator's math against the agreed regression example and edge cases.
const assert = require("assert");
const C = require("../toolkit/concession-core.js");

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok  " + name); }
  catch (e) { console.log("  FAIL " + name + "\n       " + (e && e.message)); process.exitCode = 1; }
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= (tol == null ? 0.01 : tol), `${msg || ""} expected ${b}, got ${a}`);
const base = { price: 700000, dpMode: "pct", dp: 10, rate: 7, term: 30, prog: "conv", occ: "primary", tb: "21", payer: "seller" };

console.log("Regression: $700,000, 10% down, 7%, 30-year, seller-paid 2/1");
test("base loan is $630,000", () => near(C.calc(base).loan, 630000));
test("year 1 relief ≈ $809, year 2 ≈ $414, $0 from month 25", () => {
  const R = C.calc(base), p = R.bd.periods;
  assert.strictEqual(Math.round(p[0].piSave), 809);
  assert.strictEqual(Math.round(p[1].piSave), 414);
  assert.ok(p[2].full && p[2].from === 25 && p[2].piSave === 0);
  near(R.bd.helpAt(25), 0); near(R.bd.helpAt(24), p[1].piSave);
});
test("full subsidy rounds to $14,684 from unrounded monthly differences", () => {
  const R = C.calc(base), y = R.bd.years;
  assert.strictEqual(Math.round(R.bd.subsidy), 14684);
  near(R.bd.subsidy, 12 * y[0].piSave + 12 * y[1].piSave, 1e-9);
  assert.notStrictEqual(R.bd.subsidy, 12 * Math.round(y[0].piSave) + 12 * Math.round(y[1].piSave)); // not built from rounded pieces
});
test("payment increases at months 13 and 25 are separate from savings ($395 and $414)", () => {
  const p = C.calc(base).bd.periods;
  assert.strictEqual(p[1].from, 13); assert.strictEqual(Math.round(p[1].stepUp), 395);
  assert.strictEqual(p[2].from, 25); assert.strictEqual(Math.round(p[2].stepUp), 414);
});
test("subsidized payments are figured at 5% and 6%; the note rate stays 7%", () => {
  const R = C.calc(base); assert.deepStrictEqual(R.bd.periods.map(p => p.payRate), [5, 6, 7]); assert.strictEqual(R.s.rate, 7);
});
test("share link round-trips the same numbers", () => {
  const R1 = C.calc(base), R2 = C.calc(C.decode(C.encode(base)));
  near(R2.bd.subsidy, R1.bd.subsidy, 1e-6); assert.strictEqual(R2.s.tb, "21"); assert.strictEqual(R2.s.mi, null);
});

console.log("Buydown types");
test("3/2/1 shows year 4 on as the first full payment", () => {
  const p = C.calc({ ...base, tb: "321" }).bd.periods;
  assert.deepStrictEqual(p.map(x => x.label), ["Year 1", "Year 2", "Year 3", "Year 4 on"]); assert.strictEqual(p[3].from, 37);
});
test("1/1 groups months 1–24 into one level period", () => {
  const p = C.calc({ ...base, tb: "11" }).bd.periods;
  assert.strictEqual(p.length, 2); assert.strictEqual(p[0].months, "Months 1–24"); assert.strictEqual(p[1].from, 25);
});
test("1/0 has one year of help", () => {
  const R = C.calc({ ...base, tb: "10" }); assert.strictEqual(R.bd.periods.length, 2); near(R.bd.subsidy, 12 * R.bd.years[0].piSave, 1e-9);
});
test("costs rank 3/2/1 > 2/1 > 1/1 > 1/0", () => {
  const c = C.calc(base).fund.allCosts; assert.ok(c["321"] > c["21"] && c["21"] > c["11"] && c["11"] > c["10"]);
});

console.log("Seller credit");
test("insufficient credit keeps the 2/1, shows the gap and offers the 1/0", () => {
  const R = C.calc({ ...base, credit: 5000 });
  assert.strictEqual(R.s.tb, "21"); near(R.fund.shortfall, R.bd.subsidy - 5000);
  assert.deepStrictEqual(R.fund.alternatives.map(a => a.type), ["10"]);
  assert.strictEqual(R.cmp.temp.funded, false);
});
test("excess credit goes to closing costs, rest is unused", () => {
  const R = C.calc({ ...base, credit: 40000 });           // 6% limit = $42,000; closing costs = $17,500
  near(R.fund.remainder, 40000 - R.bd.subsidy); near(R.fund.toCC, 17500); near(R.fund.unused, 40000 - R.bd.subsidy - 17500);
});
test("credit above the contribution limit is capped", () => {
  const R = C.calc({ ...base, credit: 60000 }); assert.strictEqual(R.cap.pct, 6); near(R.fund.overCap, 18000); near(R.fund.usable, 42000);
});

console.log("Monthly costs");
test("missing mortgage insurance makes a partial estimate", () => {
  const R = C.calc({ ...base, mi: null }); assert.ok(R.costs.partial); assert.deepStrictEqual(R.costs.missing, ["Mortgage insurance"]);
});
test("0 is a confirmed zero, blank is unknown", () => {
  const a = C.calc({ ...base, mi: 0.5, hoa: 0 }), b = C.calc({ ...base, mi: 0.5, hoa: "" });
  assert.ok(!a.costs.partial); assert.ok(b.costs.partial); assert.deepStrictEqual(b.costs.missing, ["HOA dues"]);
});
test("MI not required at 20% down (conventional) or on VA", () => {
  assert.ok(!C.calc({ ...base, dp: 20, mi: null }).costs.partial);
  assert.ok(!C.calc({ ...base, prog: "va", mi: null }).costs.partial);
});

console.log("Timing and comparison");
test("one-year exit: payments saved and unused subsidy are separate", () => {
  const R = C.calc({ ...base, holdMonths: 12 }), t = R.cmp.temp;
  near(t.savedE, 12 * R.bd.years[0].piSave, 1e-6); near(t.unusedE, R.bd.subsidy - t.savedE, 1e-6); assert.strictEqual(t.payoffE, 0);
});
test("points that never catch up are reported as never", () => {
  const R = C.calc({ ...base, nr: 0, pp: 0, rates: [{ rate: 7, pts: 0 }, { rate: 6.99, pts: 0.5 }] });
  assert.strictEqual(R.cmp.race.kind, "never");
});
test("points that start ahead, fall behind, then pass are reported with the month", () => {
  const R = C.calc({ ...base, rates: [{ rate: 7, pts: 0 }, { rate: 6.875, pts: 0.375 }] });
  assert.strictEqual(R.cmp.race.lead0, "b"); assert.strictEqual(R.cmp.race.kind, "overtakes"); assert.ok(R.cmp.race.month > 24);
});
test("crossing handles a tie, a lead from closing and an exact catch-up", () => {
  assert.strictEqual(C.crossing(t => t * 10, t => t * 10, 360).kind, "tie");
  assert.strictEqual(C.crossing(t => t * 10, t => 100 + t * 10, 360).kind, "leadsFromClosing");
  const r = C.crossing(t => Math.min(t, 10) * 100, t => t * 50, 360); assert.strictEqual(r.kind, "ties"); assert.strictEqual(r.month, 20);
});
test("price reduction keeps its valid math (cash, payment, payoff)", () => {
  const R = C.calc({ ...base, mi: 0.5 }), p = R.cmp.options.find(o => o.key === "price");
  near(p.dpLess, R.bd.subsidy * 0.1, 1e-6); assert.ok(p.payoffE > 0 && p.totalSave > 0);
});
test("best points choice can beat the lowest rate over a short hold", () => {
  const R = C.calc({ ...base, credit: 40000, holdMonths: 24 });
  assert.ok(R.cmp.best && R.cmp.lowest); assert.ok(R.cmp.best.rate >= R.cmp.lowest.rate);
});

console.log("Program rules");
test("investment property: temporary buydown not eligible, 2% limit", () => {
  const R = C.calc({ ...base, occ: "investment" }); assert.strictEqual(R.cap.pct, 2); assert.ok(!R.elig.tempOk); assert.ok(!R.cmp.temp.eligible);
});
test("USDA: no 3/2/1 and no buyer-funded buydown", () => {
  assert.ok(!C.calc({ ...base, prog: "usda", tb: "321" }).elig.tempOk);
  assert.ok(!C.calc({ ...base, prog: "usda", payer: "buyer" }).elig.tempOk);
  assert.ok(C.calc({ ...base, prog: "usda" }).elig.tempOk);
});
test("VA: 4% limit; normal closing costs don't use up the limit", () => {
  const R = C.calc({ ...base, prog: "va", credit: 30000 }); assert.strictEqual(R.cap.pct, 4);
  near(R.fund.usable, 28000); near(R.fund.toCC, Math.min(28000 - R.bd.subsidy, R.cc.total));
});

console.log(`\n${passed} passed${process.exitCode ? ", some failed" : ""}`);
