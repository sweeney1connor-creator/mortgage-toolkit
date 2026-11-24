/*
  Concession calculator core: scenario inputs, share-link encoding and every calculation.
  No DOM access. Used by the toolkit page (window.ConcessionCore) and by the Node tests
  in /tests (require). Keep the screen, shared links and printout on these functions so
  they always agree.

  Money is never rounded here. Round only when displaying.
*/
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ConcessionCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- constants ---------- */
  const STEPS = { "321": [3, 2, 1], "21": [2, 1], "11": [1, 1], "10": [1] };
  const LABEL = { "321": "3/2/1", "21": "2/1", "11": "1/1", "10": "1/0" };
  const TYPES = ["21", "321", "11", "10"];             // display order: 2/1 first
  const BY_COST = ["321", "21", "11", "10"];           // most to least expensive
  const PROGRAMS = { conv: "Conventional", fha: "FHA", va: "VA", usda: "USDA" };
  const OCCUPANCY = { primary: "Primary residence", second: "Second home", investment: "Investment property" };
  const SAMPLE_RATES = [
    { rate: 7.125, pts: -0.5 }, { rate: 7, pts: 0 }, { rate: 6.875, pts: 0.375 }, { rate: 6.75, pts: 1 },
    { rate: 6.625, pts: 1.75 }, { rate: 6.5, pts: 2.5 }, { rate: 6.375, pts: 3.25 }, { rate: 6.25, pts: 4 },
    { rate: 6.125, pts: 4.75 }, { rate: 6, pts: 5.5 }
  ];
  // The example a first-time visitor sees. Every one of these is editable and is listed on screen.
  const DEFAULTS = {
    price: 700000, dpMode: "pct", dp: 10, rate: 7, term: 30, prog: "conv", occ: "primary",
    tb: "21", payer: "seller", credit: null,
    tax: 1.25, ins: 1500, mi: null, hoa: 0,
    nr: 1.25, pp: 1.25, holdMonths: 84, pickRate: null,
    rates: SAMPLE_RATES, ratesSource: "", ratesDate: "",
    rent: null, rentg: 3, hvg: 0
  };
  const TOL = 0.5; // dollars: differences smaller than this are treated as ties

  /* ---------- small helpers ---------- */
  const isNum = v => typeof v === "number" && isFinite(v);
  function toNum(v) {
    if (v === null || v === undefined) return v;
    if (typeof v === "number") return isFinite(v) ? v : undefined;
    const t = String(v).trim();
    if (t === "") return null;
    const x = parseFloat(t.replace(/[^0-9.\-]/g, ""));
    return isFinite(x) ? x : undefined;
  }
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  // value or default (undefined -> default). Blank (null) -> default too.
  function req(v, d, lo, hi) { const x = toNum(v); return isNum(x) ? clamp(x, lo, hi) : d; }
  // optional value: undefined -> default, null/blank -> null (unknown), 0 stays 0 (confirmed zero)
  function opt(v, d, lo, hi) {
    if (v === undefined) return d;
    const x = toNum(v);
    if (x === null) return null;
    return isNum(x) ? clamp(x, lo, hi) : d;
  }
  const str = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n) : "");

  function pmt(rate, n, pv) { const r = rate / 1200; return r <= 0 ? pv / n : pv * r / (1 - Math.pow(1 + r, -n)); }
  function balance(rate, n, pv, k) {
    k = Math.max(0, Math.min(k, n));
    const r = rate / 1200, p = pmt(rate, n, pv);
    return r <= 0 ? pv - p * k : pv * Math.pow(1 + r, k) - p * (Math.pow(1 + r, k) - 1) / r;
  }

  /* ---------- scenario ---------- */
  function normalize(x) {
    x = x || {};
    const d = DEFAULTS, o = {};
    o.price = req(x.price, d.price, 10000, 50000000);
    o.dpMode = x.dpMode === "amt" ? "amt" : "pct";
    o.dp = o.dpMode === "pct" ? req(x.dp, d.dp, 0, 100) : req(x.dp, o.price * d.dp / 100, 0, o.price);
    o.rate = req(x.rate, d.rate, 0.5, 20);
    o.term = [30, 25, 20, 15, 10].includes(+x.term) ? +x.term : d.term;
    o.prog = PROGRAMS[x.prog] ? x.prog : (x.prog === "inv" ? "conv" : d.prog);
    o.occ = OCCUPANCY[x.occ] ? x.occ : (x.prog === "inv" ? "investment" : d.occ);
    o.tb = STEPS[x.tb] ? x.tb : d.tb;
    o.payer = x.payer === "buyer" ? "buyer" : "seller";
    o.credit = opt(x.credit, d.credit, 0, 10000000);
    o.tax = opt(x.tax, d.tax, 0, 10);
    o.ins = opt(x.ins, d.ins, 0, 100000);
    o.mi = opt(x.mi, d.mi, 0, 5);
    o.hoa = opt(x.hoa, d.hoa, 0, 100000);
    o.nr = req(x.nr, d.nr, 0, 20);
    o.pp = req(x.pp, d.pp, 0, 20);
    o.holdMonths = Math.round(req(x.holdMonths, d.holdMonths, 1, o.term * 12));
    o.pickRate = opt(x.pickRate, null, 0.5, 20);
    const rows = Array.isArray(x.rates) ? x.rates : d.rates;
    const seen = new Set();
    o.rates = rows.map(r => ({ rate: toNum(r && r.rate), pts: toNum(r && r.pts) }))
      .filter(r => isNum(r.rate) && isNum(r.pts) && r.rate > 0.5 && r.rate < 20 && Math.abs(r.pts) < 15)
      .filter(r => { const k = r.rate.toFixed(3); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 30);
    o.ratesSource = str(x.ratesSource, 80);
    o.ratesDate = str(x.ratesDate, 24);
    o.rent = opt(x.rent, d.rent, 0, 100000);
    o.rentg = req(x.rentg, d.rentg, -20, 30);
    o.hvg = req(x.hvg, d.hvg, -20, 20);
    return o;
  }
  const sameRates = (a, b) => a.length === b.length && a.every((r, i) => Math.abs(r.rate - b[i].rate) < 1e-9 && Math.abs(r.pts - b[i].pts) < 1e-9);
  function isSampleRates(s) { return sameRates(s.rates, SAMPLE_RATES) && !s.ratesSource; }

  /* ---------- share links: readable query string, no contact details or notes ---------- */
  const KEYS = [["price", "p"], ["dpMode", "dm"], ["dp", "d"], ["rate", "r"], ["term", "t"], ["prog", "g"], ["occ", "o"],
    ["tb", "b"], ["payer", "f"], ["credit", "c"], ["tax", "tx"], ["ins", "in"], ["mi", "mi"], ["hoa", "ho"],
    ["nr", "nr"], ["pp", "pp"], ["holdMonths", "h"], ["pickRate", "pk"], ["ratesSource", "qs"], ["ratesDate", "qd"],
    ["rent", "rt"], ["rentg", "rg"], ["hvg", "hv"]];
  const numOut = v => (v === null ? "" : String(+(+v).toFixed(4)));
  function encode(sc) {
    const s = normalize(sc), parts = [];
    KEYS.forEach(([k, a]) => {
      const v = s[k];
      if (typeof v === "string") { if (v) parts.push(a + "=" + encodeURIComponent(v)); }
      else parts.push(a + "=" + numOut(v));   // empty value = unknown, 0 = confirmed zero
    });
    if (!isSampleRates(s) || s.ratesSource) parts.push("q=" + s.rates.map(r => numOut(r.rate) + ":" + numOut(r.pts)).join(","));
    else parts.push("q=sample");
    parts.push("v=1");
    return parts.join("&");
  }
  function decode(qs) {
    const p = {};
    String(qs || "").replace(/^[?#]/, "").split("&").forEach(kv => {
      if (!kv) return; const i = kv.indexOf("=");
      const k = i < 0 ? kv : kv.slice(0, i); let v = i < 0 ? "" : kv.slice(i + 1);
      try { v = decodeURIComponent(v.replace(/\+/g, " ")); } catch (e) { /* keep raw */ }
      p[k] = v;
    });
    if (!p.v) return null;               // not a scenario link
    const o = {};
    KEYS.forEach(([k, a]) => { if (a in p) o[k] = p[a]; });   // "" stays "" -> unknown for optional fields
    if (p.q && p.q !== "sample") o.rates = p.q.split(",").map(x => { const [rate, pts] = x.split(":"); return { rate, pts }; });
    return normalize(o);
  }

  /* ---------- loan basics ---------- */
  function loanFor(s, price) {
    const dpAmt = s.dpMode === "pct" ? price * s.dp / 100 : Math.min(s.dp, price);
    return { price, dpAmt, loan: price - dpAmt, ltv: price > 0 ? (price - dpAmt) / price : 0 };
  }
  function miRule(s, ltv) {
    if (s.prog === "va") return { required: false, why: "VA loans don't have monthly mortgage insurance." };
    if (s.prog === "fha") return { required: true, why: "FHA loans have an annual mortgage insurance premium (MIP)." };
    if (s.prog === "usda") return { required: true, why: "USDA loans have an annual guarantee fee." };
    return ltv > 0.8 + 1e-9
      ? { required: true, why: "Conventional loans with less than 20% down need private mortgage insurance." }
      : { required: false, why: "Not needed with 20% or more down on a conventional loan." };
  }
  // Monthly costs on top of principal and interest. null = not entered (unknown), 0 = confirmed none.
  function monthlyCosts(s, price, loan) {
    const ltv = price > 0 ? loan / price : 0, rule = miRule(s, ltv), items = [];
    const add = (key, label, entered, monthly, extra) => {
      const status = entered === null ? "missing" : entered === 0 ? "zero" : "entered";
      items.push(Object.assign({ key, label, monthly: entered === null ? null : monthly, status }, extra || {}));
    };
    add("tax", "Property tax", s.tax, s.tax === null ? null : price * s.tax / 100 / 12);
    add("ins", "Homeowners insurance", s.ins, s.ins === null ? null : s.ins / 12);
    if (rule.required) add("mi", "Mortgage insurance", s.mi, s.mi === null ? null : loan * s.mi / 100 / 12, { note: rule.why });
    else if (s.mi) add("mi", "Mortgage insurance", s.mi, loan * s.mi / 100 / 12, { note: rule.why });
    else items.push({ key: "mi", label: "Mortgage insurance", monthly: 0, status: "notRequired", note: rule.why });
    add("hoa", "HOA dues", s.hoa, s.hoa === null ? null : s.hoa);
    const missing = items.filter(i => i.status === "missing");
    return { items, total: items.reduce((a, i) => a + (i.monthly || 0), 0), missing: missing.map(i => i.label), partial: missing.length > 0, miRule: rule };
  }

  /* ---------- the temporary buydown ---------- */
  function buydown(s, type, loan, piNote, extras) {
    const m = s.term * 12, steps = STEPS[type];
    const years = steps.map(st => { const payRate = Math.max(s.rate - st, 0); const pi = pmt(payRate, m, loan); return { reduction: st, payRate, pi, piSave: piNote - pi }; });
    const subsidy = years.reduce((a, y) => a + 12 * y.piSave, 0); // exact, unrounded monthly differences
    const dur = years.length * 12;
    const helpAt = t => (t >= 1 && t <= dur ? years[Math.floor((t - 1) / 12)].piSave : 0);
    const cum = t => { let a = 0; for (let y = 0; y < years.length; y++) a += Math.max(0, Math.min(12, t - y * 12)) * years[y].piSave; return a; };
    // group years that share the same payment (a 1/1 is one 24-month period)
    const periods = [];
    years.forEach((y, i) => {
      const last = periods[periods.length - 1];
      if (last && last.reduction === y.reduction) { last.to = (i + 1) * 12; last.years.push(i + 1); }
      else periods.push({ from: i * 12 + 1, to: (i + 1) * 12, years: [i + 1], reduction: y.reduction, payRate: y.payRate, pi: y.pi, piSave: y.piSave, full: false });
    });
    periods.push({ from: dur + 1, to: m, years: [years.length + 1], reduction: 0, payRate: s.rate, pi: piNote, piSave: 0, full: true });
    periods.forEach((p, i) => {
      p.total = p.pi + extras;                     // escrow items are the same with or without the buydown
      p.totalSave = p.piSave;
      p.stepUp = i === 0 ? null : p.total - periods[i - 1].total;
      p.label = p.full ? `Year ${p.years[0]} on` : p.years.length > 1 ? `Years ${p.years[0]}–${p.years[p.years.length - 1]}` : `Year ${p.years[0]}`;
      p.months = p.full ? `Month ${p.from} on` : `Months ${p.from}–${p.to}`;
    });
    return { type, label: LABEL[type], steps, years, periods, subsidy, dur, helpAt, cum };
  }

  /* ---------- contribution limits ---------- */
  function contributionLimit(s, ltv) {
    let pct, label;
    if (s.prog === "conv") {
      if (s.occ === "investment") { pct = 2; label = "Conventional investment property: 2% of the price"; }
      else if (ltv > 0.9 + 1e-9) { pct = 3; label = "Conventional, less than 10% down: 3% of the price"; }
      else if (ltv > 0.75 + 1e-9) { pct = 6; label = "Conventional, 10% to 25% down: 6% of the price"; }
      else { pct = 9; label = "Conventional, more than 25% down: 9% of the price"; }
    } else if (s.prog === "fha") { pct = 6; label = "FHA: 6% of the price"; }
    else if (s.prog === "usda") { pct = 6; label = "USDA: 6% of the price"; }
    else { pct = 4; label = "VA: seller concessions up to 4% of the home's value (normal closing costs and market-rate points don't count)"; }
    return { pct, amount: s.price * pct / 100, label };
  }
  // Put leftover seller money toward the buyer's closing costs, within the program limit.
  // VA: normal (non-recurring) closing costs don't count toward the 4% limit; prepaids do.
  function toClosingCosts(s, left, cc, capRoom) {
    if (left <= 0) return { toCC: 0, unused: 0, counted: 0 };
    if (s.prog === "va") {
      const toNR = Math.min(left, cc.nr), toPP = Math.min(left - toNR, cc.pp, Math.max(0, capRoom));
      return { toCC: toNR + toPP, unused: left - toNR - toPP, counted: toPP };
    }
    const to = Math.min(left, cc.total, Math.max(0, capRoom));
    return { toCC: to, unused: left - to, counted: to };
  }

  /* ---------- eligibility and qualifying ---------- */
  function eligibility(s, ltv, cap, bd) {
    const temp = [], general = [], confirm = [];
    if (s.prog !== "conv" && s.occ !== "primary")
      general.push({ level: "no", text: `${PROGRAMS[s.prog]} loans are for a home the buyer will live in. A ${OCCUPANCY[s.occ].toLowerCase()} would need a conventional loan.` });
    if (s.prog === "conv" && s.occ === "investment")
      temp.push({ level: "no", text: "Fannie Mae and Freddie Mac don't allow temporary buydowns on investment properties. Points, a price reduction or a closing-cost credit can still work." });
    if (s.prog === "usda" && STEPS[bd.type][0] > 2)
      temp.push({ level: "no", text: "USDA limits a buydown to 2% below the note rate, so a 3/2/1 isn't allowed. A 2/1, 1/1 or 1/0 is." });
    if (s.payer === "buyer") {
      if (s.prog === "usda") temp.push({ level: "no", text: "USDA doesn't allow buydown funds to come from the buyer." });
      else confirm.push("whether the lender allows the buyer to fund their own temporary buydown");
    }
    if (s.payer === "seller" && !temp.some(t => t.level === "no")) {
      if (s.prog === "va") temp.push({ level: "ok", text: "A seller-paid temporary buydown counts toward VA's 4% concession limit. Normal closing costs the seller pays don't." });
      else temp.push({ level: "ok", text: `Seller-paid buydown funds count toward the ${cap.label.replace(/:.*/, "")} contribution limit of ${cap.pct}% of the price.` });
    }
    if (s.prog === "va") confirm.push("that any seller-paid points are at market rates (points above market count toward VA's 4% limit)");
    confirm.push("the lender's own buydown rules and today's pricing");
    return { temp, general, confirm, tempOk: !temp.some(t => t.level === "no") && !general.some(g => g.level === "no") };
  }
  function qualifying(s, fullPayment, costs) {
    const who = s.prog === "va"
      ? "VA has the lender qualify the buyer on the full payment that starts after the buydown ends. The buydown can count as a strength in the file, but it doesn't lower the payment used to qualify."
      : `${PROGRAMS[s.prog]} lenders qualify the buyer at the full note-rate payment, not the reduced early payments.`;
    return { payment: fullPayment, partial: costs.partial, text: who };
  }

  /* ---------- funding: how much credit it takes ---------- */
  function funding(s, ctx, bd) {
    const { cc, cap } = ctx;
    const need = bd.subsidy, offered = s.credit;
    const out = { need, offered, cap, mode: s.payer, alternatives: [], overLimit: 0 };
    const costOf = t => buydown(s, t, ctx.loan, ctx.piNote, 0).subsidy;
    out.allCosts = {}; TYPES.forEach(t => (out.allCosts[t] = costOf(t)));
    if (s.payer === "seller") out.overLimit = Math.max(0, need - cap.amount);
    if (offered === null) return out;
    const usable = s.payer === "seller" ? Math.min(offered, cap.amount) : offered;
    out.overCap = offered - usable;
    out.usable = usable;
    if (usable + 0.005 < need) {
      out.shortfall = need - usable;
      out.alternatives = BY_COST.filter(t => t !== bd.type && out.allCosts[t] < need && out.allCosts[t] <= usable + 0.005)
        .map(t => ({ type: t, label: LABEL[t], cost: out.allCosts[t], left: usable - out.allCosts[t] }));
      return out;
    }
    out.remainder = usable - need;
    if (s.payer === "seller") {
      const a = toClosingCosts(s, out.remainder, cc, cap.amount - need);
      out.toCC = a.toCC; out.unused = a.unused + out.overCap;
    } else { out.kept = out.remainder; }
    return out;
  }

  /* ---------- comparison: same money, used four ways ---------- */
  // "Cash savings" = cash at closing + payments saved so far. A smaller payoff is counted separately.
  function crossing(a, b, m) { // from b's point of view: when does b catch a?
    const d = t => b(t) - a(t);
    let tie = true; for (let t = 0; t <= m; t++) if (Math.abs(d(t)) > TOL) { tie = false; break; }
    if (tie) return { kind: "tie" };
    const lead0 = d(0) > TOL ? "b" : d(0) < -TOL ? "a" : "even";
    let aLed = false, aLedFrom = null;
    for (let t = 0; t <= m; t++) {
      const v = d(t);
      if (v < -TOL) { if (!aLed) { aLed = true; aLedFrom = t; } }
      else if (aLed) return { kind: Math.abs(v) <= TOL ? "ties" : "overtakes", month: t, aLedFrom, lead0 };
    }
    if (!aLed) return { kind: "leadsFromClosing", lead0 };
    return { kind: "never", aLedFrom, lead0 };
  }

  function compare(s, ctx, bd, fund) {
    const { m, loan, piNote, costs, cc, cap, base } = ctx;
    const seller = s.payer === "seller";
    const budget = s.credit !== null ? s.credit : bd.subsidy;
    const usable = seller ? Math.min(budget, cap.amount) : budget;
    const E = Math.min(s.holdMonths, m);
    const baseTotal = piNote + costs.total;
    const opts = [];

    // 1. temporary buydown (the requested type, even if the credit falls short)
    {
      const T = bd.subsidy, funded = usable + 0.005 >= T;
      let cash = 0, unused = 0, kept = 0;
      if (seller) { if (funded) { const a = toClosingCosts(s, usable - T, cc, cap.amount - T); cash = a.toCC; unused = a.unused + (budget - usable); } }
      else { cash = -T; kept = Math.max(0, budget - T); }
      const elig = ctx.elig;
      opts.push({
        key: "temp", name: `${bd.label} buydown`, cost: T, funded, gap: funded ? 0 : T - usable,
        eligible: elig.tempOk && (!seller || T <= cap.amount + 0.005),
        why: !elig.tempOk ? (elig.temp.concat(elig.general).find(x => x.level === "no") || {}).text
          : seller && T > cap.amount + 0.005 ? `It costs more than the ${cap.pct}% contribution limit.` : "",
        cash, unused, kept,
        payAt: t => (bd.helpAt(t) ? baseTotal - bd.helpAt(t) : baseTotal),
        saved: t => bd.cum(t), payoff: () => 0, unusedSubsidy: t => T - bd.cum(t),
        changes: bd.periods.slice(1).map(p => ({ month: p.from, total: p.total, up: p.stepUp }))
      });
    }
    // 2. price reduction (seller) or extra down payment (buyer)
    {
      let price2, L;
      if (seller) { price2 = s.price - budget; L = loanFor(s, price2); }
      else { price2 = s.price; const l0 = loanFor(s, s.price); L = { price: s.price, dpAmt: l0.dpAmt + budget, loan: Math.max(0, l0.loan - budget), ltv: (l0.loan - budget) / s.price }; }
      const pi2 = pmt(s.rate, m, L.loan), costs2 = monthlyCosts(s, price2, L.loan);
      const total2 = pi2 + costs2.total, save = baseTotal - total2;
      const dpLess = base.dpAmt - L.dpAmt, ccLess = seller ? (cc.total - price2 * (s.nr + s.pp) / 100) : 0;
      opts.push({
        key: "price", name: seller ? "Price reduction" : "Extra down payment", cost: budget, funded: true, eligible: true, why: "",
        price2, loan2: L.loan, pi: pi2, piSave: piNote - pi2, totalSave: save, costs2,
        cash: seller ? dpLess + ccLess : -budget, dpLess, ccLess,
        payAt: () => total2, saved: t => save * t,
        payoff: t => balance(s.rate, m, loan, t) - balance(s.rate, m, L.loan, t), changes: []
      });
    }
    // 3. closing-cost credit (seller only)
    if (seller) {
      const a = toClosingCosts(s, usable, cc, cap.amount);
      opts.push({ key: "cc", name: "Closing-cost credit", cost: budget, funded: true, eligible: true, why: "",
        cash: a.toCC, unused: a.unused + (budget - usable), payAt: () => baseTotal, saved: () => 0, payoff: () => 0, changes: [] });
    }
    // 4. permanent points: every rate below the note rate on the sheet
    const noteRow = s.rates.find(r => Math.abs(r.rate - s.rate) < 0.0005), notePts = noteRow ? noteRow.pts : 0;
    const rates = s.rates.filter(r => r.rate < s.rate - 0.0005).sort((a, b) => b.rate - a.rate).map(r => {
      const cost = (r.pts - notePts) / 100 * loan, pi = pmt(r.rate, m, loan), save = piNote - pi;
      const counted = s.prog === "va" ? 0 : cost;           // VA: market-rate points don't count toward 4%
      const affordable = cost <= (seller ? (s.prog === "va" ? budget : usable) : budget) + 0.005 && counted <= (seller ? cap.amount : Infinity) + 0.005;
      let cash = 0, unused = 0;
      if (seller && affordable) { const pool = s.prog === "va" ? budget : usable; const a = toClosingCosts(s, pool - cost, cc, cap.amount - counted); cash = a.toCC; unused = a.unused + (budget - pool); }
      if (!seller) cash = -cost;
      const o = {
        key: "pts", rate: r.rate, ptsRaw: r.pts, pts: r.pts - notePts, name: `${+r.rate.toFixed(3)}% with points`, cost, pi, piSave: save, totalSave: save,
        affordable, eligible: affordable, funded: affordable, why: affordable ? "" : `Its points cost more than the ${seller ? "credit" : "cash"} available.`,
        cash, unused, payAt: () => baseTotal - save, saved: t => save * t,
        payoff: t => balance(s.rate, m, loan, t) - balance(r.rate, m, loan, t), changes: [],
        recover: save > 0.005 && cost > 0 ? Math.ceil(cost / save) : cost <= 0 ? 0 : null
      };
      return o;
    });
    // totals at the exit date
    const all = opts.concat(rates);
    all.forEach(o => {
      o.now = o.payAt(1);
      o.savedE = o.saved(E); o.payoffE = Math.max(0, o.payoff(E));
      o.totalE = o.cash + o.savedE + o.payoffE;
      o.cashAt = t => o.cash + o.saved(t);
      if (o.key === "temp") o.unusedE = o.unusedSubsidy(E);
    });
    const affordable = rates.filter(r => r.affordable && r.piSave > 0.005);
    let best = null, bestTies = [];
    affordable.forEach(r => { if (!best || r.totalE > best.totalE + TOL) best = r; });
    if (best) bestTies = affordable.filter(r => Math.abs(r.totalE - best.totalE) <= TOL);
    const picked = (s.pickRate !== null && affordable.find(r => Math.abs(r.rate - s.pickRate) < 0.0005)) || best;
    const temp = opts[0];
    const race = picked ? crossing(t => temp.cashAt(t), t => picked.cashAt(t), m) : null;
    // pairwise step-down recovery: what the extra points buy compared with the next-higher rate
    rates.forEach((r, i) => { const up = i > 0 ? rates[i - 1] : null; const dc = up ? r.cost - up.cost : r.cost, ds = up ? r.piSave - up.piSave : r.piSave; r.stepRecover = ds > 0.005 && dc > 0 ? Math.ceil(dc / ds) : null; r.stepFrom = up ? up.rate : s.rate; });
    const lowest = affordable.length ? affordable[affordable.length - 1] : null;

    const field = opts.concat(picked ? [picked] : []).filter(o => o.eligible && o.funded !== false);
    const pickMax = f => { if (!field.length) return { winners: [], value: null }; const v = Math.max(...field.map(f)); return { winners: field.filter(o => Math.abs(f(o) - v) <= TOL), value: v }; };
    const pickMin = f => { if (!field.length) return { winners: [], value: null }; const v = Math.min(...field.map(f)); return { winners: field.filter(o => Math.abs(f(o) - v) <= TOL), value: v }; };
    return {
      budget, usable, E, baseTotal, options: opts, rates, affordable, best, bestTies, picked, lowest, race, temp,
      mostCash: pickMax(o => o.cash), lowestNow: pickMin(o => o.now), mostValue: pickMax(o => o.totalE),
      notePts, hasNoteRow: !!noteRow, sample: isSampleRates(s)
    };
  }

  /* ---------- everything ---------- */
  function calc(input) {
    const s = normalize(input), m = s.term * 12;
    const base = loanFor(s, s.price), loan = base.loan, piNote = pmt(s.rate, m, loan);
    const costs = monthlyCosts(s, s.price, loan);
    const cc = { nr: s.price * s.nr / 100, pp: s.price * s.pp / 100 }; cc.total = cc.nr + cc.pp;
    const cap = contributionLimit(s, base.ltv);
    const bd = buydown(s, s.tb, loan, piNote, costs.total);
    const elig = eligibility(s, base.ltv, cap, bd);
    const ctx = { m, loan, piNote, costs, cc, cap, base, elig };
    const fund = funding(s, ctx, bd);
    const cmp = compare(s, ctx, bd, fund);
    const fullPayment = piNote + costs.total;
    return { s, m, base, loan, ltv: base.ltv, piNote, costs, cc, cap, bd, elig, fund, cmp, fullPayment, qual: qualifying(s, fullPayment, costs) };
  }

  return { STEPS, LABEL, TYPES, PROGRAMS, OCCUPANCY, DEFAULTS, SAMPLE_RATES, TOL,
    pmt, balance, normalize, encode, decode, calc, buydown, crossing, monthlyCosts, contributionLimit, isSampleRates };
});
