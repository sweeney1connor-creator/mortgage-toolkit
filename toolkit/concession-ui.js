/* Concession calculator screen. All math comes from concession-core.js (window.ConcessionCore). */
(function () {
  "use strict";
  const C = window.ConcessionCore;
  const $ = id => document.getElementById(id);
  if (!C || !$("cResults")) return;

  const LO = { name: "Connor Sweeney", nmls: "2875791", phone: "(916) 846-5567", tel: "+19168465567", email: "connor@coasthomeloans.com", co: "Coast Home Loans", parent: "Secure Choice Lending, NMLS 1689518" };
  const KEY = "coast-concession-v3", OLDKEY = "coast-concession-v2";

  /* ---------- formatting ---------- */
  const fmt = v => (v < -0.5 ? "−$" : "$") + Math.round(Math.abs(v)).toLocaleString("en-US");
  const fmt2 = v => "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = v => +(+v).toFixed(3) + "%";
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const yrs = mo => { const y = mo / 12; return Number.isInteger(y) ? `${y} year${y === 1 ? "" : "s"}` : `${y.toFixed(1)} years`; };
  const listAnd = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + (a.length > 2 ? "," : "") + " and " + a[a.length - 1];
  const num = v => { const t = String(v == null ? "" : v).trim(); if (t === "") return null; const x = parseFloat(t.replace(/[^0-9.\-]/g, "")); return isFinite(x) ? x : null; };
  const money = v => (v == null ? "" : Math.round(v).toLocaleString("en-US"));

  /* ---------- scenario state ---------- */
  let S = null, shared = false, example = false;
  function fromHash() { const h = location.hash || "", i = h.indexOf("?"); if (i < 0 || !/^#concession\?/.test(h)) return null; try { return C.decode(h.slice(i + 1)); } catch (e) { return null; } }
  function migrate(v) {
    const n = x => num(x);
    const o = { price: n(v.price), dp: n(v.dp), rate: n(v.rate), term: v.term, prog: v.prog, tb: v.tb, payer: v.payer,
      tax: n(v.tax), ins: n(v.ins), mi: n(v.mip) > 0 ? n(v.mip) : null, hoa: n(v.hoa), nr: n(v.nr), pp: n(v.pp),
      holdMonths: n(v.hold) ? n(v.hold) * 12 : undefined, rent: n(v.rent), rentg: n(v.rentg), hvg: n(v.hvg),
      credit: v.concAuto === false ? n(v.conc) : null };
    if (Array.isArray(v.rows)) o.rates = v.rows.map(r => ({ rate: r.rate, pts: r.pts }));
    Object.keys(o).forEach(k => { if (o[k] === undefined) delete o[k]; });
    return C.normalize(o);
  }
  (function init() {
    const u = fromHash();
    if (u) { S = u; shared = true; return; }
    try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); if (v) { S = C.normalize(v); example = !!v._example; return; } } catch (e) { }
    try { const v = JSON.parse(localStorage.getItem(OLDKEY) || "null"); if (v) { S = migrate(v); return; } } catch (e) { }
    S = C.normalize(C.DEFAULTS); example = true;
  })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, S, { _example: example }))); } catch (e) { } }
  const shareHash = () => "#concession?" + C.encode(S);

  /* ---------- form <-> scenario ---------- */
  const F = id => $("c_" + id);
  function writeForm() {
    F("price").value = money(S.price);
    F("dp").value = S.dpMode === "pct" ? +(+S.dp).toFixed(3) : money(S.dp);
    ["dpPct", "dpAmt"].forEach(id => { const on = (id === "dpPct") === (S.dpMode === "pct"); F(id).setAttribute("aria-pressed", on); F(id).classList.toggle("on", on); });
    F("dpUnit").textContent = S.dpMode === "pct" ? "%" : "";
    F("dpPre").textContent = S.dpMode === "pct" ? "" : "$";
    F("rate").value = S.rate; F("term").value = String(S.term); F("prog").value = S.prog; F("occ").value = S.occ; F("payer").value = S.payer;
    F("credit").value = money(S.credit);
    F("tax").value = S.tax == null ? "" : S.tax; F("ins").value = money(S.ins); F("mi").value = S.mi == null ? "" : S.mi; F("hoa").value = money(S.hoa);
    F("nr").value = S.nr; F("pp").value = S.pp; F("qsrc").value = S.ratesSource; F("qdate").value = S.ratesDate;
    F("rent").value = money(S.rent); F("rentg").value = S.rentg; F("hvg").value = S.hvg;
    drawRows();
  }
  function readForm() {
    const o = Object.assign({}, S);
    o.price = num(F("price").value); o.dp = num(F("dp").value); o.rate = num(F("rate").value); o.term = F("term").value;
    o.prog = F("prog").value; o.occ = F("occ").value; o.payer = F("payer").value; o.credit = num(F("credit").value);
    o.tax = num(F("tax").value); o.ins = num(F("ins").value); o.mi = num(F("mi").value); o.hoa = num(F("hoa").value);
    o.nr = num(F("nr").value); o.pp = num(F("pp").value); o.ratesSource = F("qsrc").value; o.ratesDate = F("qdate").value;
    o.rent = num(F("rent").value); o.rentg = num(F("rentg").value); o.hvg = num(F("hvg").value);
    o.rates = rows.map(r => ({ rate: r.rate, pts: r.pts }));
    ["price", "dp", "rate", "nr", "pp", "rentg", "hvg"].forEach(k => { if (o[k] === null) delete o[k]; }); // required fields fall back to defaults
    return C.normalize(o);
  }
  function changed(newS) {
    S = newS; example = false; save();
    if (shared) { try { history.replaceState(null, "", shareHash()); } catch (e) { } }
    render();
  }

  /* ---------- rate sheet rows ---------- */
  let rows = [];
  function drawRows() {
    rows = S.rates.map(r => ({ rate: r.rate, pts: r.pts }));
    paintRows();
  }
  function paintRows() {
    $("quotes").innerHTML = `<span class="h">Rate %</span><span class="h">Points</span><span class="h" style="text-align:right">Cost</span><span></span>` +
      rows.map((q, i) => `<div class="ctl"><input id="qr${i}" data-i="${i}" data-k="rate" inputmode="decimal" aria-label="Row ${i + 1} rate" value="${q.rate ?? ""}"></div>
      <div class="ctl"><input id="qp${i}" data-i="${i}" data-k="pts" inputmode="decimal" aria-label="Row ${i + 1} points" value="${q.pts ?? ""}"></div>
      <span class="cost num" id="qc${i}">—</span><button type="button" class="x" data-del="${i}" aria-label="Remove row ${i + 1}">×</button>`).join("");
  }
  $("quotes").addEventListener("input", e => { const t = e.target; if (t.dataset.i == null) return; rows[+t.dataset.i][t.dataset.k] = t.value; changed(readForm()); });
  $("quotes").addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (!b) return; rows.splice(+b.dataset.del, 1); paintRows(); changed(readForm()); });
  $("addRow").onclick = () => { if (rows.length >= 30) return; rows.push({ rate: "", pts: "" }); paintRows(); $("qr" + (rows.length - 1)).focus(); };
  $("sampleRows").onclick = () => { rows = C.SAMPLE_RATES.map(r => ({ ...r })); F("qsrc").value = ""; F("qdate").value = ""; paintRows(); changed(readForm()); };
  $("clearRows").onclick = () => { rows = [{ rate: "", pts: "" }]; paintRows(); changed(readForm()); };

  /* ---------- form events ---------- */
  const form = $("form");
  form.addEventListener("input", e => { if (e.target.closest("#quotes")) return; changed(readForm()); });
  form.addEventListener("change", e => { if (e.target.closest("#quotes")) return; changed(readForm()); });
  form.addEventListener("submit", e => e.preventDefault());
  ["price", "credit", "ins", "hoa", "rent"].forEach(k => F(k).addEventListener("blur", () => { const v = num(F(k).value); if (v !== null) F(k).value = money(v); }));
  F("dpPct").onclick = () => setDpMode("pct");
  F("dpAmt").onclick = () => setDpMode("amt");
  function setDpMode(mode) {
    if (S.dpMode === mode) return;
    const amt = S.dpMode === "pct" ? S.price * S.dp / 100 : S.dp;
    const o = Object.assign({}, readForm(), { dpMode: mode, dp: mode === "pct" ? (S.price ? amt / S.price * 100 : 0) : amt });
    S = C.normalize(o); writeForm(); changed(S);
  }

  /* ---------- view mode for prepared scenarios ---------- */
  const layout = $("cLayout");
  function setEditing(on) {
    layout.classList.toggle("viewmode", shared && !on);
    $("cEdit").setAttribute("aria-expanded", on ? "true" : "false");
    $("cEdit").textContent = on ? "Hide assumptions" : "Edit assumptions";
    if (on) { form.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => F("price").focus({ preventScroll: true }), 300); }
  }
  $("cEdit").onclick = () => setEditing(layout.classList.contains("viewmode"));
  function focusField(id) {
    if (layout.classList.contains("viewmode")) setEditing(true);
    const el = F(id); if (!el) return;
    const d = el.closest("details"); if (d) d.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => el.focus({ preventScroll: true }), 250);
  }

  /* ---------- live chart (cumulative cash savings) ---------- */
  function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(raw || 1))); const f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  let chartData = null;
  function wireChart() {
    const svg = $("cChart"), c = chartData; if (!svg || !c) return;
    const wrap = svg.parentNode, tip = wrap.querySelector(".ctip"), hov = svg.querySelector(".hov");
    let cur = null;
    function show(mo) {
      mo = Math.max(0, Math.min(c.span, Math.round(mo))); cur = mo;
      const xx = c.x(mo), rs = c.rows(mo);
      hov.style.display = "";
      const ln = hov.querySelector("line"); ln.setAttribute("x1", xx); ln.setAttribute("x2", xx);
      hov.querySelectorAll("circle").forEach((d, i) => { d.setAttribute("cx", xx); d.setAttribute("cy", c.y(rs[i].v)); d.setAttribute("fill", rs[i].color); });
      tip.innerHTML = `<b>${mo === 0 ? "Closing day" : `Month ${mo} (year ${Math.floor((mo - 1) / 12) + 1})`}</b>` + rs.map(r => `<div><i style="background:${r.color}"></i><span>${esc(r.label)}</span><em>${fmt(r.v)}</em></div>`).join("") + `<p>${c.foot(mo)}</p>`;
      tip.hidden = false;
      const box = svg.getBoundingClientRect(), wb = wrap.getBoundingClientRect(), px = box.left - wb.left + xx / c.W * box.width, tw = tip.offsetWidth;
      tip.style.left = Math.max(4, Math.min(px + 14 + tw > wb.width ? px - 14 - tw : px + 14, wb.width - tw - 4)) + "px";
    }
    const at = e => { const b = svg.getBoundingClientRect(); return ((e.clientX - b.left) / b.width * c.W - c.L) / (c.W - c.L - c.R) * c.span; };
    svg.addEventListener("pointermove", e => show(at(e)));
    svg.addEventListener("pointerdown", e => show(at(e)));
    svg.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { hov.style.display = "none"; tip.hidden = true; } });
    svg.addEventListener("keydown", e => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; e.preventDefault(); show((cur == null ? c.start : cur) + d * (e.shiftKey ? 12 : 1)); });
    svg.addEventListener("focus", () => show(cur == null ? c.start : cur));
    svg.addEventListener("blur", () => { hov.style.display = "none"; tip.hidden = true; });
  }

  /* ---------- render ---------- */
  function render() {
    const R = C.calc(S), s = R.s, bd = R.bd, fund = R.fund, cmp = R.cmp, seller = s.payer === "seller";
    const who = seller ? "the seller" : "you";
    const tl = bd.label, E = cmp.E, partial = R.costs.partial;
    const out = [];

    // rail helpers
    $("c_loanOut").textContent = `${fmt(R.base.dpAmt)} down (${pct(+(R.base.dpAmt / s.price * 100).toFixed(2))}) · loan ${fmt(R.loan)}`;
    $("c_taxOut").textContent = s.tax == null ? "Not entered" : `${fmt(s.price * s.tax / 100 / 12)} a month`;
    const miItem = R.costs.items.find(i => i.key === "mi");
    $("c_miOut").textContent = miItem.status === "notRequired" ? "Not needed: " + miItem.note.replace(/^Not needed with /, "with ") : miItem.status === "missing" ? "Required. Not entered yet." : `${fmt(miItem.monthly)} a month`;
    $("c_creditLbl").textContent = seller ? "Seller credit offered (optional)" : "Cash you'd put toward this (optional)";
    rows.forEach((q, i) => {
      const el = $("qc" + i); if (!el) return; const r = num(q.rate), p = num(q.pts); el.classList.remove("note");
      if (r === null || p === null) { el.textContent = "—"; return; }
      if (Math.abs(r - s.rate) < 0.0005) { el.textContent = "Note"; el.classList.add("note"); return; }
      el.textContent = r > s.rate ? "—" : fmt((p - cmp.notePts) / 100 * R.loan);
    });

    // shared-scenario bar and share links
    $("cBar").hidden = !shared;
    $("cBarTxt").textContent = `${fmt(s.price)} home · ${fmt(R.base.dpAmt)} down · ${pct(s.rate)} fixed · ${tl} buydown`;
    const path = "/toolkit/" + shareHash();
    document.querySelectorAll(".cshare").forEach(b => { b.setAttribute("data-path", path); b.setAttribute("data-title", `${tl} buydown breakdown · ${LO.name}`); });

    // print header (screen-hidden)
    out.push(`<div class="printhead"><img src="/assets/logo-wide.png" alt="Coast Home Loans" width="150" height="48"><div><b>${LO.name} · Loan Officer · NMLS ${LO.nmls}</b><span>${LO.co} · ${LO.phone} · ${LO.email}</span><span>Prepared ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} · ${esc(location.origin + path)}</span></div></div>`);

    // example assumptions
    if (example && !shared) out.push(`<div class="note exnote"><b>This is an example you can change.</b> ${assumptionsText(R)} Change any of it on the left.</div>`);

    /* ===== 1. the payment schedule ===== */
    const tiles = bd.periods.map((p, i) => {
      const prev = bd.periods[i - 1];
      return `<div class="per${p.full ? " full" : ""}">
        <span class="plbl">${p.label}</span><span class="pmo">${p.months}</span>
        <b class="ppay num">${fmt(p.total)}</b><span class="punit">a month${partial ? ", partial estimate" : ""}</span>
        ${p.full ? `<span class="psave none">Full payment. No more help.</span>` : `<span class="psave">${fmt(p.piSave)} less a month than with no buydown</span>`}
        ${p.stepUp != null ? `<span class="pup">Up ${fmt(p.stepUp)} from ${prev.label.toLowerCase().replace(" on", "")}</span>` : `<span class="pup first">Starting payment</span>`}
        <span class="prate">${p.full ? `At your ${pct(s.rate)} note rate` : `Figured at ${pct(p.payRate)}*`}</span>
      </div>`;
    }).join("");
    const helpRates = bd.periods.filter(p => !p.full);
    const rateWords = helpRates.length === 1 ? `${pct(helpRates[0].payRate)}${helpRates[0].years.length > 1 ? ` for all ${helpRates[0].years.length} years` : ""}` : listAnd(helpRates.map(p => `${pct(p.payRate)} in ${p.label.toLowerCase()}`));
    const why = `Your loan's rate is fixed at <b>${pct(s.rate)}</b> for all ${s.term} years. For the first ${bd.dur} months, <b>${fmt(bd.subsidy)}</b> ${seller ? "the seller pays at closing" : "you pay at closing"} covers part of each payment, so you pay as if the rate were ${rateWords}. That help ends after month ${bd.dur}. From month ${bd.dur + 1} you pay the full <b>${fmt(R.fullPayment)}</b>${partial ? " (partial estimate)" : ""} for the rest of the loan.`;
    const typeBtns = C.TYPES.map(t => `<button type="button" class="tbb${t === s.tb ? " on" : ""}" data-tb="${t}" aria-pressed="${t === s.tb}">${C.LABEL[t]}</button>`).join("");
    const incl = R.costs.items.map(i => {
      const val = i.status === "missing" ? `<em class="miss">Not entered</em>` : i.status === "notRequired" ? `<em>$0 · not needed</em>` : i.status === "zero" ? `<em>$0 · none</em>` : `<b class="num">${fmt(i.monthly)}</b>`;
      const det = i.key === "tax" && s.tax != null ? ` <span>${pct(s.tax)} of the price a year</span>` : i.key === "ins" && s.ins != null ? ` <span>${fmt(s.ins)} a year</span>` : i.key === "mi" && i.status !== "notRequired" && s.mi != null ? ` <span>${pct(s.mi)} of the loan a year</span>` : i.key === "mi" ? ` <span>${esc(i.note)}</span>` : "";
      return `<li><span class="il">${i.label}${det}</span>${val}<button type="button" class="ied" data-focus="${i.key}">${i.status === "missing" ? "Add" : "Edit"}</button></li>`;
    }).join("");
    out.push(`<section class="card sched" id="cSched" aria-labelledby="cSchedH">
      <div class="cardhead"><h3 id="cSchedH">Your monthly payment</h3><span>${seller ? "Seller-paid" : "Buyer-paid"} ${tl} buydown</span></div>
      <div class="tbpick" role="group" aria-label="Buydown type">${typeBtns}</div>
      ${partial ? `<div class="partial"><b>Partial estimate.</b> Missing: ${esc(listAnd(R.costs.missing.map(x => x.toLowerCase())))}. The real payment will be higher. <button type="button" class="linkbtn" data-focus="${R.costs.items.find(i => i.status === "missing").key}">Add it</button></div>` : ""}
      ${!R.elig.tempOk ? `<div class="partial no"><b>This buydown isn't allowed here.</b> ${esc((R.elig.temp.concat(R.elig.general).find(x => x.level === "no") || {}).text || "")}</div>` : ""}
      <div class="periods n${bd.periods.length}">${tiles}</div>
      <p class="schedwhy">${why}</p>
      <details class="incl"><summary>What's in this payment</summary>
        <ul class="incll"><li><span class="il">Principal and interest <span>full payment at ${pct(s.rate)}; the buydown covers part of it early on</span></span><b class="num">${fmt(R.piNote)}</b><span></span></li>${incl}
        <li class="tot"><span class="il">Full monthly payment${partial ? " (partial estimate)" : ""}</span><b class="num">${fmt(R.fullPayment)}</b><span></span></li></ul>
        <p class="cap">Principal-and-interest savings and total-payment savings are the same here, because a buydown doesn't change taxes, insurance or HOA.</p></details>
      <p class="cap">*${listAnd(helpRates.map(p => pct(p.payRate)))} ${helpRates.length > 1 ? "are" : "is"} only used to figure your reduced payments. ${helpRates.length > 1 ? "They aren't" : "It isn't"} your interest rate. Payments are estimates.</p>
    </section>`);

    /* ===== 2. funding ===== */
    {
      let body = "";
      const need = fund.need, offered = fund.offered;
      const formula = bd.years.length > 1 ? bd.years.map(y => `12 × ${fmt2(y.piSave)}`).join(" + ") : `12 × ${fmt2(bd.years[0].piSave)}`;
      let third = "";
      if (offered !== null) {
        if (fund.shortfall > 0) third = `<div class="fk bad"><span>Short by</span><b class="num">${fmt(fund.shortfall)}</b><em>${fmt(fund.usable)} usable of ${fmt(offered)} offered</em></div>`;
        else third = `<div class="fk good"><span>${seller ? "Left over" : "You'd keep"}</span><b class="num">${fmt(fund.remainder)}</b><em>${fmt(fund.usable)} usable of ${fmt(offered)} offered</em></div>`;
      }
      body += `<div class="fundgrid${offered === null ? " two" : ""}"><div class="fk need"><span>Needed for the ${tl}</span><b class="num">${fmt(need)}</b><em>${formula}</em></div>
        <div class="fk"><span>${seller ? "Credit offered" : "Cash available"}</span><b class="num">${offered === null ? "—" : fmt(offered)}</b><em>${offered === null ? "Not entered" : seller ? "From the seller" : "From you"}</em></div>${third}</div>`;
      body += `<div class="credit2"><label for="c_credit2">${seller ? "Seller credit offered" : "Cash you'd put toward this"}</label><div class="ctl"><i>$</i><input id="c_credit2" inputmode="numeric" placeholder="Not entered" value="${money(offered)}"></div><button type="button" class="mini" id="c_credit2go">Check</button></div>`;
      const msgs = [];
      if (offered === null) msgs.push(`It takes <b>${fmt(need)}</b> from ${who} at closing to fund this ${tl}. That's the exact total of the monthly differences above, rounded for display.`);
      else if (fund.shortfall > 0) {
        msgs.push(`The ${fmt(offered)} ${seller ? "credit" : "you have"} ${fund.overCap > 0.5 ? `(of which ${fmt(fund.usable)} can be used under the limit) ` : ""}doesn't cover the ${tl}. It's <b>${fmt(fund.shortfall)} short</b>. The schedule above still shows the ${tl} you picked.`);
        if (fund.alternatives.length) msgs.push(`It would cover ${fund.alternatives.length === 1 ? "this instead" : "one of these instead"}: ` + fund.alternatives.map(a => `<button type="button" class="mini alt" data-tb="${a.type}">Switch to a ${a.label} (${fmt(a.cost)})</button>`).join(" "));
        else msgs.push(`It isn't enough for any temporary buydown. Even a 1/0 takes ${fmt(fund.allCosts["10"])}.`);
      } else if (seller) {
        msgs.push(`The credit covers the ${tl} with <b>${fmt(fund.remainder)}</b> to spare.${fund.remainder > 0.5 ? ` Up to <b>${fmt(fund.toCC)}</b> of that can go toward your closing costs (estimated at ${fmt(R.cc.total)})${fund.unused > 0.5 ? `, and <b>${fmt(fund.unused)}</b> would go unused under these assumptions. Lenders can't give leftover credit back as cash` : ""}.` : ""}`);
      } else msgs.push(`You'd spend <b>${fmt(need)}</b> and keep ${fmt(fund.remainder)}.`);
      if (seller && fund.overCap > 0.5) msgs.push(`The ${fmt(offered)} offered is more than the limit, so only ${fmt(fund.usable)} can be used.`);
      if (seller && fund.overLimit > 0.5) msgs.push(`<b>Heads up:</b> the ${tl} costs more than the ${R.cap.pct}% limit (${fmt(R.cap.amount)}).`);
      body += msgs.map(m => `<p class="fmsg">${m}</p>`).join("");
      if (seller) body += `<p class="lim"><span>Seller contribution limit</span>${esc(R.cap.label)} = <b>${fmt(R.cap.amount)}</b></p>`;
      body += `<div class="qualbox"><b>How the lender looks at affordability</b><p>${esc(R.qual.text)} Here that's about <b>${fmt(R.qual.payment)}</b> a month${partial ? " plus what's still missing" : ""}.</p></div>`;
      const checks = R.elig.general.concat(R.elig.temp).map(c => `<li class="${c.level}">${esc(c.text)}</li>`).join("");
      body += `<ul class="checks">${checks}<li class="confirm">Confirm with your lender: ${esc(listAnd(R.elig.confirm))}.</li></ul>`;
      out.push(`<section class="card fund" id="cFund" aria-labelledby="cFundH"><div class="cardhead"><h3 id="cFundH">How much ${seller ? "seller credit" : "cash"} this takes</h3><span>${tl} buydown</span></div>${body}</section>`);
    }

    /* ===== 3. what if the credit were used differently ===== */
    out.push(compareSection(R));

    /* ===== 4. renting vs owning (only when rent is entered) ===== */
    if (s.rent) out.push(rentSection(R));

    /* ===== 5. share, print, ask ===== */
    const askText = `Hi Connor, I have a question about this ${tl} buydown scenario: ${location.origin}${path}`;
    out.push(`<section class="card acts"><div class="cardhead"><h3>Keep this or ask about it</h3></div>
      <div class="actrow">
        <button type="button" class="sharebtn cshare light" data-path="${esc(path)}" data-title="${esc(tl)} buydown breakdown"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2.5M5 5.2 8 2.2l3 3M3.5 8.5v4.5h9V8.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sl">Share this breakdown</span></button>
        <button type="button" class="mini" id="cPrint2">Print or save as PDF</button>
      </div>
      <div class="ask"><b>Ask ${LO.name.split(" ")[0]} about this scenario</b>
        <div class="askrow"><a class="mini solid" href="sms:${LO.tel}?&body=${encodeURIComponent(askText)}">Text</a><a class="mini" href="mailto:${LO.email}?subject=${encodeURIComponent(`Question about a ${tl} buydown`)}&body=${encodeURIComponent(askText)}">Email</a><a class="mini" href="tel:${LO.tel}">Call ${LO.phone}</a></div>
        <p class="cap">Your link carries only the numbers above. No names, contact details or notes.</p></div>
    </section>`);

    /* ===== fine print ===== */
    out.push(`<section class="fine"><p><b>Assumptions.</b> ${assumptionsText(R)}</p>
      <p>Estimates for illustration only, not a loan offer or commitment to lend. Rates, points and fees change daily and depend on credit, property, loan amount and program. Temporary buydown funds are held in escrow and reduce payments only during the buydown period; if the loan is paid off early, the buydown agreement decides what happens to unused funds.</p>
      <p>${LO.name}, NMLS ${LO.nmls} · ${LO.co}. Parent company: ${LO.parent}. Equal Housing Opportunity.</p></section>`);

    $("cResults").innerHTML = out.join("");
    wireChart();
  }

  function assumptionsText(R) {
    const s = R.s, c = R.costs.items, g = k => c.find(i => i.key === k);
    const lc = l => l.replace(/^(Property|Homeowners|Mortgage)/, w => w.toLowerCase());
    const cost = (i, extra) => i.status === "missing" ? `${lc(i.label)} not entered` : i.status === "notRequired" ? `no mortgage insurance (${i.note.replace(/\.$/, "").toLowerCase()})` : i.status === "zero" ? `${lc(i.label)} $0` : `${lc(i.label)} ${extra}`;
    const ratesNote = R.cmp.sample ? "sample rate-sheet pricing (illustrative)" : `rate sheet ${s.ratesSource ? "from " + s.ratesSource : "entered by hand"}${s.ratesDate ? ", as of " + s.ratesDate : ""}`;
    return esc(`${fmt(s.price)} purchase, ${fmt(R.base.dpAmt)} down (${pct(+(R.base.dpAmt / s.price * 100).toFixed(2))}), ${fmt(R.loan)} loan, ${s.term}-year fixed at ${pct(s.rate)}, ${s.prog === "conv" ? "conventional" : C.PROGRAMS[s.prog]} loan on a ${C.OCCUPANCY[s.occ].toLowerCase()}, ${s.payer === "seller" ? "seller-paid" : "buyer-paid"} ${R.bd.label} buydown. `
      + `Monthly: ${cost(g("tax"), `${pct(s.tax)} of the price a year`)}, ${cost(g("ins"), `${fmt(s.ins)} a year`)}, ${cost(g("mi"), `${pct(s.mi)} of the loan a year`)}, ${cost(g("hoa"), `${fmt(s.hoa)} a month`)}. `
      + `Buyer closing costs estimated at ${pct(s.nr + s.pp)} of the price. ${s.credit === null ? "Seller credit not entered." : `${s.payer === "seller" ? "Seller credit" : "Buyer cash"} ${fmt(s.credit)}.`} Uses ${ratesNote}.`);
  }

  /* ---------- comparison section ---------- */
  function compareSection(R) {
    const s = R.s, cmp = R.cmp, bd = R.bd, E = cmp.E, seller = s.payer === "seller", tl = bd.label;
    const temp = cmp.temp, price = cmp.options.find(o => o.key === "price"), ccO = cmp.options.find(o => o.key === "cc"), pk = cmp.picked;
    const chips = [12, 24, 36, 60, 84].map(m => `<button type="button" class="chip${E === m ? " on" : ""}" data-hold="${m}" aria-pressed="${E === m}">${m / 12} yr${m > 12 ? "s" : ""}</button>`).join("");
    const custom = ![12, 24, 36, 60, 84].includes(E);
    const budgetLine = seller
      ? `Using the same <b>${fmt(cmp.budget)}</b> from the seller${s.credit === null ? ` (what the ${tl} costs)` : ""}${cmp.usable < cmp.budget - 0.5 ? `, of which ${fmt(cmp.usable)} fits under the limit` : ""}.`
      : `Using the same <b>${fmt(cmp.budget)}</b> of your own cash.`;
    const opts = [temp, price].concat(ccO ? [ccO] : []).concat(pk ? [pk] : []);
    const nameOf = o => o.key === "pts" ? `${pct(o.rate)} with points` : o.name;
    const card = o => {
      const flag = !o.eligible ? `<span class="otag no">Not allowed</span>` : o.funded === false ? `<span class="otag no">Needs ${fmt(o.gap)} more</span>` : "";
      const change = o.changes.length ? `Goes up ${o.changes.map(c => `${fmt(c.up)} in month ${c.month}`).join(", then ")}` : "Stays the same";
      return `<div class="opt${!o.eligible || o.funded === false ? " dim" : ""}"><span class="on">${esc(nameOf(o))}</span>${flag}
        <span class="ol">${o.key === "temp" ? `${fmt(o.cost)} lowers your first ${bd.dur} months` : o.key === "price" ? (seller ? `Home sells for ${fmt(o.price2)}` : `Loan drops to ${fmt(o.loan2)}`) : o.key === "cc" ? `Pays ${fmt(o.cash)} of your closing costs` : `${+o.pts.toFixed(3)} points, ${fmt(o.cost)}`}</span>
        <dl><div><dt>Payment now</dt><dd class="num">${fmt(o.now)}</dd></div><div><dt>Later</dt><dd>${change}</dd></div><div><dt>Cash at closing</dt><dd class="num">${o.cash > 0.5 ? fmt(o.cash) + " less" : o.cash < -0.5 ? fmt(-o.cash) + " more" : "No change"}</dd></div></dl></div>`;
    };
    const parts = [];
    parts.push(`<p class="lead2">${budgetLine} How long do you expect to keep this mortgage before you sell or refinance?</p>
      <div class="chips" role="group" aria-label="How long you'll keep the mortgage">${chips}<span class="chip cust${custom ? " on" : ""}"><label for="c_holdc">Other</label><input id="c_holdc" inputmode="decimal" value="${custom ? +(E / 12).toFixed(2) : ""}" placeholder="yrs" aria-label="Years you'll keep the mortgage"></span></div>
      <div class="opts">${opts.map(card).join("")}</div>`);

    // the questions
    const qa = [];
    const field = opts.filter(o => o.eligible && o.funded !== false);
    const named = ws => listAnd(ws.map(o => o.key === "pts" ? nameOf(o) : `the ${nameOf(o).replace(/^[A-Z][a-z]/, w => w.toLowerCase())}`));
    // Q1 cash
    {
      const w = cmp.mostCash.winners;
      let a;
      if (!w.length) a = "None of these options are available with these assumptions.";
      else if (cmp.mostCash.value <= 0.5) a = seller ? "None of them lower your cash to close." : `Every option uses your cash. ${named(cmp.mostCash.winners)} uses the least: ${fmt(-cmp.mostCash.value)}.`;
      else a = `${cap1(named(w))} ${w.length > 1 ? "tie at" : "leaves you"} <b>${fmt(cmp.mostCash.value)}</b> ${w.length > 1 ? "each" : "more in your pocket at closing"}. ` +
        field.filter(o => !w.includes(o)).map(o => `${cap1(nameOf(o))}: ${o.cash > 0.5 ? fmt(o.cash) + " less to bring" : o.cash < -0.5 ? fmt(-o.cash) + " more to bring" : "no change"}`).join(". ") + "." +
        (price && price.eligible && seller ? ` The price reduction's figure is ${fmt(price.dpLess)} less down payment plus about ${fmt(price.ccLess)} in closing costs that scale with price (an estimate at ${pct(s.nr + s.pp)} of the price).` : "");
      qa.push(["Which leaves me with the most cash at closing?", a]);
    }
    // Q2 lowest payment now
    {
      const w = cmp.lowestNow.winners;
      let a = w.length ? `${cap1(named(w))}${w.length > 1 ? " tie" : ""}: <b>${fmt(cmp.lowestNow.value)}</b> a month to start${R.costs.partial ? " (partial estimate)" : ""}.` : "None of these options are available.";
      const t = w.find(o => o.key === "temp");
      if (t) a += ` It ${t.changes.map((c, i) => `${i ? "then " : ""}goes up <b>${fmt(c.up)}</b> in month ${c.month}`).join(", ")}, to ${fmt(R.fullPayment)}, and stays there.`;
      else if (w.length) a += " It stays the same for the life of the loan.";
      if (!t && temp.eligible && temp.funded) a += ` The ${tl} starts lower at ${fmt(temp.now)} but rises to ${fmt(R.fullPayment)} by month ${bd.dur + 1}.`;
      qa.push(["Which gives me the lowest payment now, and when does it change?", a]);
    }
    // Q3 time to recover points
    {
      let a;
      if (!cmp.rates.length) a = "There are no rates below the note rate on the rate sheet, so there's no points option to check.";
      else if (!pk) a = `None of the lower rates on the sheet fit the ${fmt(cmp.budget)}. The cheapest, ${pct(cmp.rates[0].rate)}, costs ${fmt(cmp.rates[0].cost)}.`;
      else a = `${pct(pk.rate)} costs ${+pk.pts.toFixed(3)} points, <b>${fmt(pk.cost)}</b>, and lowers principal and interest by <b>${fmt(pk.piSave)}</b> a month. ` +
        (pk.recover ? `The monthly savings add up to the cost of the points after <b>${pk.recover} months</b> (${yrs(pk.recover)}). That's the time to recover the cost of points.${pk.recover > E ? ` You plan to keep the loan ${yrs(E)}, so you'd leave before that.` : ` You plan to keep it ${yrs(E)}, so you'd get there.`}` : "Its savings never recover the cost.") +
        (seller ? ` ${seller ? "The seller pays for the points, so this is really about whether the seller's money works harder here than elsewhere." : ""}` : "");
      qa.push(["How long until the points pay for themselves?", a]);
    }
    // Q4 overtaking
    {
      let a, chart = "";
      if (!pk) a = "There's no affordable points option to compare with.";
      else if (!temp.eligible) a = `The ${tl} isn't allowed here, so there's nothing to race.`;
      else {
        const r = cmp.race, P = pct(pk.rate), lead = pk.cash > temp.cash + 0.5 ? ` because ${fmt(pk.cash - temp.cash)} of leftover credit goes to your closing costs` : "";
        const def = `Counting cash at closing (including leftover credit used for closing costs) plus payments saved so far. A smaller loan payoff isn't counted here; it's in the next answer.`;
        if (r.kind === "tie") a = `They're even every month.`;
        else if (r.kind === "leadsFromClosing") a = `${P} is ahead from closing day${lead} and never falls behind the ${tl}.`;
        else if (r.kind === "never") a = `${r.lead0 === "b" ? `${P} starts ahead${lead}, but the ${tl} passes it in month ${r.aLedFrom}` : `The ${tl} is ahead from the first payment`}, and ${P} <b>never catches up</b> within the ${s.term}-year loan.`;
        else {
          const verb = r.kind === "ties" ? `draws even with it in <b>month ${r.month}</b> (${yrs(r.month)}) and pulls ahead after that` : `catches up and passes it in <b>month ${r.month}</b> (${yrs(r.month)})`;
          a = r.lead0 === "b" ? `${P} starts ahead on closing day${lead}. The ${tl} passes it in month ${r.aLedFrom} as its bigger early savings pile up. Then ${P} ${verb}, because its savings never stop.` : `The ${tl} is ahead from the first payment. ${P} ${verb}, because its savings never stop.`;
        }
        const dE = pk.cashAt(E) - temp.cashAt(E);
        a += ` At your ${yrs(E)} mark, ${Math.abs(dE) <= C.TOL ? "they're tied" : `${dE > 0 ? P : "the " + tl} is ahead by <b>${fmt(Math.abs(dE))}</b>`}. <span class="def">${def}</span>`;
        chart = chartBlock(R, temp, pk);
      }
      qa.push([`Does a permanent rate ever overtake the ${tl}?`, a + chart]);
    }
    // Q5 exit breakdown
    {
      const list = opts.filter(o => o.eligible && o.funded !== false);
      const mx = Math.max(1, ...list.map(o => Math.max(0, o.cash) + o.savedE + o.payoffE + (o.unusedE || 0)));
      const w = cmp.mostValue.winners;
      const bars = list.map(o => `<li><div class="xn"><b>${esc(nameOf(o))}</b><span class="xt num">${fmt(o.totalE)}</span></div>
        <div class="xbar">${o.cash > 0.5 ? `<i class="c1" style="width:${o.cash / mx * 100}%"></i>` : ""}${o.savedE > 0.5 ? `<i class="c2" style="width:${o.savedE / mx * 100}%"></i>` : ""}${o.payoffE > 0.5 ? `<i class="c3" style="width:${o.payoffE / mx * 100}%"></i>` : ""}${o.unusedE > 0.5 ? `<i class="c4" style="width:${o.unusedE / mx * 100}%"></i>` : ""}</div>
        <div class="xparts">${[o.cash > 0.5 ? `${fmt(o.cash)} cash at closing` : o.cash < -0.5 ? `${fmt(-o.cash)} paid at closing` : "", o.savedE > 0.5 ? `${fmt(o.savedE)} in payments saved` : "", o.payoffE > 0.5 ? `${fmt(o.payoffE)} smaller payoff` : ""].filter(Boolean).join(" + ") || "Nothing by this date"}${o.unusedE > 0.5 ? `<span class="unused">${fmt(o.unusedE)} of buydown funds not used yet. Not counted: the buydown agreement decides whether it goes to your loan balance or somewhere else.</span>` : ""}</div></li>`).join("");
      let a = w.length ? `If you sell or refinance after <b>${yrs(E)}</b>, ${named(w)} ${w.length > 1 ? "tie for" : "comes out"} ahead${w.length > 1 ? " the most value" : ""} at about <b>${fmt(cmp.mostValue.value)}</b>.` : "None of these options are available.";
      if (cmp.best && cmp.lowest && cmp.best !== cmp.lowest && cmp.affordable.length > 1) a += ` We checked all ${cmp.affordable.length} rates the ${seller ? "credit" : "cash"} can buy: over ${yrs(E)}, ${pct(cmp.best.rate)} is worth the most${cmp.bestTies.length > 1 ? ` (tied with ${listAnd(cmp.bestTies.filter(r => r !== cmp.best).map(r => pct(r.rate)))})` : ""}. The lowest affordable rate, ${pct(cmp.lowest.rate)}, is worth ${fmt(cmp.best.totalE - cmp.lowest.totalE)} less because its extra points take longer to pay back than you'll keep the loan.`;
      a += `<ol class="xlist">${bars}</ol><div class="legend"><span><i style="background:var(--blue)"></i>Cash at closing</span><span><i style="background:var(--accent)"></i>Payments saved</span><span><i style="background:var(--blue-line)"></i>Smaller payoff</span><span><i class="hatch"></i>Unused buydown funds (not counted)</span></div>`;
      if (price && seller) a += `<p class="def">The price reduction assumes the home sells for the same later whichever way you buy it, so a smaller payoff is money you keep. Its lower payment includes about ${fmt(price.totalSave - price.piSave)} a month in property tax${price.costs2 && R.costs.items.find(i => i.key === "mi").status === "entered" ? " and mortgage insurance" : ""} on top of ${fmt(price.piSave)} in principal and interest. For the seller, a ${fmt(cmp.budget)} price cut and a ${fmt(cmp.budget)} credit net the same; a credit keeps the recorded price at ${fmt(s.price)}, which protects comparable sales.</p>`;
      qa.push([`If I sell or refinance after ${yrs(E)}, what's each option worth?`, a]);
    }
    parts.push(`<div class="qa">${qa.map(([q, a]) => `<div class="qi"><h4>${esc(q)}</h4><div class="qaa">${a}</div></div>`).join("")}</div>`);

    // full rate table
    if (cmp.rates.length) {
      const src = cmp.sample ? `<span class="srcbadge">Sample pricing for illustration</span>` : `<span class="srcbadge real">${esc(s.ratesSource || "Pricing entered by hand")}${s.ratesDate ? " · as of " + esc(s.ratesDate) : ""}</span>`;
      const trs = cmp.rates.map(r => {
        const race = C.crossing(t => temp.cashAt(t), t => r.cashAt(t), R.m);
        const raceTxt = !temp.eligible ? "—" : race.kind === "tie" ? "Tied" : race.kind === "leadsFromClosing" ? "Ahead from closing" : race.kind === "never" ? "Never" : `Month ${race.month}`;
        return `<tr class="pick${pk === r ? " on" : ""}${r.affordable ? "" : " over"}" data-rate="${r.rate}" tabindex="0" aria-label="Compare ${pct(r.rate)}">
          <td><b>${pct(r.rate)}</b><span class="sub">${+r.pts.toFixed(3)} pts</span></td><td>${fmt(r.cost)}${r.affordable ? "" : `<span class="sub warnsub">More than the ${seller ? "credit" : "cash"}</span>`}</td>
          <td>${fmt(r.piSave)}</td><td>${r.recover ? r.recover + " mo" : "—"}</td><td>${r.stepRecover ? `${r.stepRecover} mo<span class="sub">vs ${pct(r.stepFrom)}</span>` : "—"}</td>
          <td>${r.affordable ? fmt(r.totalE) : "—"}</td><td>${raceTxt}</td></tr>`;
      }).join("");
      parts.push(`<details class="more" id="cRates"${ratesOpen ? " open" : ""}><summary>Every rate on the rate sheet</summary><p class="cap">${src} Tap a row to compare it above. "Time to recover" is the points' cost divided by the monthly savings. "Passes the ${tl}" is the month its cash savings overtake the ${tl}'s.</p>
        <div class="tablewrap"><table class="rtab2"><thead><tr><th>Rate</th><th>Points cost</th><th>Saves a month</th><th>Time to recover</th><th>Extra points vs. next rate</th><th>Worth by ${yrs(E)}</th><th>Passes the ${tl}</th></tr></thead><tbody>${trs}</tbody></table></div></details>`);
    }
    return `<section class="card cmp" id="cCmp" aria-labelledby="cCmpH"><div class="cardhead"><h3 id="cCmpH">What if I used the ${seller ? "seller credit" : "money"} differently?</h3><span>Your timeline changes the answer</span></div>${parts.join("")}</section>`;
  }
  const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
  let ratesOpen = false;

  function chartBlock(R, temp, pk) {
    const r = R.cmp.race, E = R.cmp.E, m = R.m;
    const span = Math.min(m, Math.max(E, (r && r.month ? r.month : 0) + 12, R.bd.dur + 12, 60));
    const W = 640, H = 230, L = 56, Rr = 14, T = 14, B = 28;
    const vals = []; for (let t = 0; t <= span; t++) vals.push(temp.cashAt(t), pk.cashAt(t));
    const lo = Math.min(0, ...vals), hi = Math.max(...vals, 1) * 1.08;
    const x = t => L + (W - L - Rr) * t / span, y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const line = f => { const p = []; for (let t = 0; t <= span; t++) p.push(`${x(t).toFixed(1)},${y(f(t)).toFixed(1)}`); return p.join(" "); };
    const st = niceStep((hi - lo) / 4); let grid = "";
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) grid += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.abs(v) >= 1000 ? (v < 0 ? "−" : "") + "$" + Math.round(Math.abs(v) / 1000) + "k" : "$" + v}</text>`;
    const ys = span > 180 ? 5 : span > 72 ? 2 : 1; let xt = ""; for (let yr = 0; yr * 12 <= span; yr += ys) xt += `<text x="${x(yr * 12)}" y="${H - 8}" text-anchor="middle">${yr ? "Yr " + yr : "0"}</text>`;
    const eLine = E <= span ? `<line x1="${x(E)}" x2="${x(E)}" y1="${T}" y2="${H - B}" stroke="var(--muted)" stroke-dasharray="3 3"/><text x="${x(E) + 4}" y="${T + 10}">You keep it ${yrs(E)}</text>` : "";
    const dot = r && r.month && r.month <= span ? `<circle cx="${x(r.month)}" cy="${y(pk.cashAt(r.month))}" r="5" fill="var(--ink)" stroke="var(--surface)" stroke-width="2"/>` : "";
    const P = pct(pk.rate), tl = R.bd.label;
    chartData = { W, L, R: Rr, span, start: Math.min(E, span), x, y,
      rows: t => [{ label: tl + " buydown", v: temp.cashAt(t), color: "var(--accent)" }, { label: P + " with points", v: pk.cashAt(t), color: "var(--blue)" }],
      foot: t => { const d = pk.cashAt(t) - temp.cashAt(t); return Math.abs(d) <= C.TOL ? "Even so far." : `${d > 0 ? P : "The " + tl} is ahead by ${fmt(Math.abs(d))}`; } };
    return `<div class="chartwrap hoverable"><svg class="chart" id="cChart" tabindex="0" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cash savings so far, month by month, ${tl} buydown versus ${P}. Use the arrow keys to step through months.">${grid}${xt}${eLine}
      <polyline points="${line(t => temp.cashAt(t))}" fill="none" stroke="var(--accent)" stroke-width="2.5"/><polyline points="${line(t => pk.cashAt(t))}" fill="none" stroke="var(--blue)" stroke-width="2.5"/>${dot}
      <g class="hov" style="display:none"><line y1="${T}" y2="${H - B}" stroke="var(--ink)"/><circle r="5" stroke="var(--surface)" stroke-width="2"/><circle r="5" stroke="var(--surface)" stroke-width="2"/></g>
      <rect x="${L}" y="${T}" width="${W - L - Rr}" height="${H - T - B}" fill="transparent"/></svg><div class="ctip" hidden></div></div>
      <div class="legend"><span><i style="background:var(--accent)"></i>${tl} buydown</span><span><i style="background:var(--blue)"></i>${P} with points</span><span class="hint2">Hover or tap the chart for any month.</span></div>`;
  }

  function rentSection(R) {
    const s = R.s, E = R.cmp.E, g = s.rentg / 100;
    let rent = 0, paid = 0; for (let t = 1; t <= E; t++) { rent += s.rent * Math.pow(1 + g, Math.floor((t - 1) / 12)); paid += R.cmp.temp.payAt(t); }
    const prin = R.loan - C.balance(s.rate, R.m, R.loan, E), grow = s.price * (Math.pow(1 + s.hvg / 100, E / 12) - 1), keep = prin + Math.max(0, grow);
    return `<section class="card rentcard2"><div class="cardhead"><h3>Rent builds nothing. Owning builds equity.</h3><span>Over ${yrs(E)}</span></div>
      <div class="rcols"><div class="rcol rent"><span class="rk">Renting</span><div class="rpaid">Pays <b class="num">${fmt(rent)}</b></div><div class="rkeep"><span>Keeps</span><b class="num">$0</b></div></div>
      <div class="rcol own"><span class="rk">Owning with the ${R.bd.label}</span><div class="rpaid">Pays <b class="num">${fmt(paid)}</b>${R.costs.partial ? " (partial estimate)" : ""}</div><div class="rkeep"><span>Keeps</span><b class="num">${fmt(keep)}</b></div></div></div>
      <p class="cap">"Keeps" is loan principal paid off${s.hvg ? ` plus ${pct(s.hvg)} a year in home value change` : ""}. Owning also pays interest, taxes and insurance, and the payment is ${fmt(R.bd.periods[0].total - s.rent)} ${R.bd.periods[0].total >= s.rent ? "more" : "less"} than rent in year 1. Rent rises ${pct(s.rentg)} a year. Home values can go down as well as up.</p></section>`;
  }

  /* ---------- result interactions ---------- */
  const res = $("cResults");
  res.addEventListener("click", e => {
    const tb = e.target.closest("[data-tb]"); if (tb) { changed(C.normalize(Object.assign({}, S, { tb: tb.dataset.tb }))); const h = $("cSched"); if (h && tb.classList.contains("alt")) h.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    const hold = e.target.closest("[data-hold]"); if (hold) { changed(C.normalize(Object.assign({}, S, { holdMonths: +hold.dataset.hold }))); return; }
    const f = e.target.closest("[data-focus]"); if (f) { focusField(f.dataset.focus); return; }
    const tr = e.target.closest("tr.pick"); if (tr) { changed(C.normalize(Object.assign({}, S, { pickRate: +tr.dataset.rate }))); return; }
    if (e.target.id === "cPrint2") { window.print(); return; }
    if (e.target.id === "c_credit2go") applyCredit2();
  });
  res.addEventListener("keydown", e => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("tr.pick")) { e.preventDefault(); e.target.click(); }
    if (e.key === "Enter" && e.target.id === "c_credit2") { e.preventDefault(); applyCredit2(); }
    if (e.key === "Enter" && e.target.id === "c_holdc") { e.preventDefault(); applyHold(); }
  });
  res.addEventListener("change", e => { if (e.target.id === "c_credit2") applyCredit2(); if (e.target.id === "c_holdc") applyHold(); });
  res.addEventListener("toggle", e => { if (e.target.id === "cRates") ratesOpen = e.target.open; }, true);
  function applyCredit2() { const v = num($("c_credit2").value); F("credit").value = money(v); changed(readForm()); const fnd = $("cFund"); if (fnd) fnd.scrollIntoView({ block: "nearest" }); }
  function applyHold() { const y = num($("c_holdc").value); if (y && y > 0) changed(C.normalize(Object.assign({}, S, { holdMonths: Math.round(y * 12) }))); }
  $("cPrint").onclick = () => window.print();
  window.addEventListener("beforeprint", () => document.querySelectorAll("#cResults details.incl").forEach(d => (d.open = true)));

  /* ---------- a different scenario link opened while the page is up ---------- */
  window.addEventListener("hashchange", () => {
    const u = fromHash(); if (!u) return;
    if (C.encode(u) === C.encode(S) && shared) return;
    S = u; shared = true; example = false; save(); writeForm(); setEditing(false); render();
  });

  /* ---------- rate sheet reading (only inside Claude; the public site types rates in) ---------- */
  let sampleFn = null;
  const drop = $("drop"), fileIn = $("sheetFile"), statusEl = $("sheetStatus");
  const setStatus = (html, kind) => { statusEl.hidden = !html; statusEl.className = "status " + (kind || ""); statusEl.innerHTML = html || ""; };
  (async () => {
    try { const sm = window.claude && window.claude.use ? await window.claude.use("sample") : null; const lim = sm ? await sm.limits().catch(() => null) : null; if (sm && lim && lim.images) { sampleFn = sm; drop.hidden = false; return; } } catch (e) { }
  })();
  const PROMPT = lock => `This image is a snip of a mortgage lender's rate sheet. Extract every interest rate row for ONE product.
If several lock periods or columns are shown, use the column that best matches "${lock || "30-day"}"; otherwise use the shortest lock.
Convert each price to POINTS THE BORROWER PAYS, as a percent of the loan:
- Prices quoted around 100 (e.g. 99.250, 100.000, 101.125): points = 100 - price. So 99.25 -> 0.75 (cost), 101.125 -> -1.125 (credit).
- Prices quoted as discount/rebate around 0: a cost is positive and a credit/rebate is negative. Parentheses or "rebate"/"credit" columns mean negative.
Sanity check: lower rates must cost MORE points than higher rates. If your signs come out the other way, flip them.
Reply with only JSON in this shape: {"product":"30yr Fixed Conforming","lock":"30-day","rows":[{"rate":6.5,"points":1.25},{"rate":6.625,"points":0.875}]}
Use plain numbers. Skip blank or unreadable rows. Do not invent rows.`;
  async function readSheet(file) {
    if (!file || !sampleFn) return;
    if (!/^image\//.test(file.type)) { setStatus("That file isn't an image.", "warn"); return; }
    drop.classList.add("busy"); setStatus("Reading the rate sheet…", "");
    try {
      const data = await sampleFn.json(PROMPT("30-day"), { images: [file] });
      let rs = (data && Array.isArray(data.rows) ? data.rows : []).map(r => ({ rate: +r.rate, pts: +r.points })).filter(r => isFinite(r.rate) && r.rate > 0.5 && r.rate < 20 && isFinite(r.pts) && Math.abs(r.pts) < 15);
      if (!rs.length) { setStatus("No rates could be read from that image.", "warn"); return; }
      rs.sort((a, b) => a.rate - b.rate); if (rs.length > 1 && rs[0].pts < rs[rs.length - 1].pts) rs.forEach(r => (r.pts = -r.pts));
      rows = rs.slice(0, 30); paintRows();
      F("qsrc").value = [data.product, data.lock].filter(x => typeof x === "string" && x.trim()).join(" · ").slice(0, 80);
      F("qdate").value = new Date().toLocaleDateString("en-US");
      setStatus(`Read ${rs.length} rates. Check them against the sheet before you share numbers.`, "ok");
      changed(readForm());
    } catch (e) { setStatus("Reading the rate sheet failed. Type the rates in instead.", "warn"); }
    finally { drop.classList.remove("busy"); fileIn.value = ""; }
  }
  $("pick").onclick = e => { e.stopPropagation(); fileIn.click(); };
  fileIn.addEventListener("change", () => readSheet(fileIn.files[0]));

  /* ---------- start ---------- */
  writeForm();
  if (shared) { save(); setEditing(false); }
  render();
})();
