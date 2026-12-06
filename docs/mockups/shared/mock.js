// Sample data, formatters and small SVG chart builders shared by the mockups.
// "Today" is fixed at Dec 6, 2026 so every mockup shows the same picture.
(function () {
  const TODAY = new Date(2026, 11, 6);

  const STAGES = [
    { key: "new", label: "New", prob: 10, bg: "var(--sea)", fg: "var(--ink)", ink: "var(--sea-ink)" },
    { key: "qualified", label: "Qualified", prob: 25, bg: "var(--mari)", fg: "var(--ink)", ink: "var(--mari-ink)" },
    { key: "proposal", label: "Proposal", prob: 50, bg: "var(--coral)", fg: "var(--ink)", ink: "var(--coral-ink)" },
    { key: "negotiation", label: "Negotiation", prob: 75, bg: "var(--cer)", fg: "#fff", ink: "var(--cer)" },
    { key: "won", label: "Won", prob: 100, bg: "var(--midnight)", fg: "var(--mist)", ink: "var(--ink)" },
    { key: "lost", label: "Lost", prob: 0, bg: "var(--mist)", fg: "var(--ink)", ink: "var(--ink-2)" },
  ];
  const OPEN = ["new", "qualified", "proposal", "negotiation"];

  const CONTACTS = {
    MR: "Marcus Reed", AK: "Ana Kim", JL: "Jordan Lee", DS: "Dana Shah",
    PO: "Priya Okafor", TH: "Tom Hale", EV: "Elena Voss",
  };

  const d = (y, m, day) => new Date(y, m - 1, day);
  const DEALS = [
    // New
    { name: "Fleet telematics pilot", org: "Northwind Logistics", c: "MR", stage: "new", value: 42000, close: d(2027, 2, 18) },
    { name: "Clinic scheduling rollout", org: "Brightwater Health", c: "AK", stage: "new", value: 68500, close: d(2027, 3, 3) },
    { name: "Point-of-sale refresh", org: "Harbor & Pine Retail", c: "JL", stage: "new", value: 91000, close: d(2027, 3, 20) },
    { name: "Annual support renewal", org: "Keystone Fabrication", c: "DS", stage: "new", value: 18000, close: d(2027, 1, 15) },
    { name: "Data warehouse audit", org: "Ledgerline Advisory", c: "PO", stage: "new", value: 24500, close: d(2026, 11, 28) },
    // Qualified
    { name: "ERP integration", org: "Summit Ridge Manufacturing", c: "TH", stage: "qualified", value: 135000, close: d(2027, 2, 2) },
    { name: "Route optimization", org: "Northwind Logistics", c: "MR", stage: "qualified", value: 57000, close: d(2027, 1, 22) },
    { name: "Patient portal redesign", org: "Brightwater Health", c: "AK", stage: "qualified", value: 112000, close: d(2027, 3, 12) },
    { name: "Inventory analytics", org: "Harbor & Pine Retail", c: "JL", stage: "qualified", value: 38000, close: d(2026, 12, 1) },
    { name: "Security review", org: "Corvid Software", c: "EV", stage: "qualified", value: 29000, close: d(2027, 1, 8) },
    // Proposal
    { name: "Warehouse sensors, phase 2", org: "Keystone Fabrication", c: "DS", stage: "proposal", value: 184000, close: d(2027, 1, 30) },
    { name: "Compliance reporting suite", org: "Ledgerline Advisory", c: "PO", stage: "proposal", value: 76000, close: d(2026, 12, 19) },
    { name: "Developer platform license", org: "Corvid Software", c: "EV", stage: "proposal", value: 148000, close: d(2027, 1, 14) },
    { name: "Loyalty program build", org: "Harbor & Pine Retail", c: "JL", stage: "proposal", value: 64000, close: d(2026, 11, 21) },
    // Negotiation
    { name: "Multi-site rollout", org: "Summit Ridge Manufacturing", c: "TH", stage: "negotiation", value: 226000, close: d(2026, 12, 22) },
    { name: "Telehealth expansion", org: "Brightwater Health", c: "AK", stage: "negotiation", value: 97000, close: d(2026, 12, 15) },
    { name: "Carrier portal", org: "Northwind Logistics", c: "MR", stage: "negotiation", value: 52000, close: d(2027, 1, 9) },
    // Won (most recent first)
    { name: "Cloud migration", org: "Corvid Software", c: "EV", stage: "won", value: 118000, close: d(2026, 12, 2) },
    { name: "Shop floor tablets", org: "Keystone Fabrication", c: "DS", stage: "won", value: 46000, close: d(2026, 11, 26) },
    { name: "Advisory retainer 2027", org: "Ledgerline Advisory", c: "PO", stage: "won", value: 36000, close: d(2026, 11, 19) },
    { name: "Staff training program", org: "Brightwater Health", c: "AK", stage: "won", value: 12500, close: d(2026, 11, 12) },
    // Lost
    { name: "Self-checkout kiosk pilot", org: "Harbor & Pine Retail", c: "JL", stage: "lost", value: 33000, close: d(2026, 11, 30) },
    { name: "Freight API", org: "Northwind Logistics", c: "MR", stage: "lost", value: 21000, close: d(2026, 11, 14) },
    { name: "Plant energy audit", org: "Summit Ridge Manufacturing", c: "TH", stage: "lost", value: 44000, close: d(2026, 10, 28) },
  ];
  DEALS.forEach((x) => {
    x.prob = STAGES.find((s) => s.key === x.stage).prob;
    x.isOpen = OPEN.includes(x.stage);
    x.isLate = x.isOpen && x.close < TODAY;
    x.expected = (x.value * x.prob) / 100;
  });
  const MORE_CLOSED = { won: 41, lost: 21 }; // older closed deals not drawn on the board

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const REVENUE_WON = [84000, 62000, 118000, 96000, 141000, 127000, 109000, 156000, 172000, 148000, 193000, 118000];
  const DEALS_WON = [3, 2, 4, 3, 5, 4, 3, 5, 5, 4, 6, 1];
  const DEALS_LOST = [2, 3, 1, 2, 2, 3, 2, 1, 3, 2, 2, 1];

  // Value of every deal that ever reached each stage (spec DB4).
  const FUNNEL = [
    { key: "new", label: "New", value: 3420000, count: 88 },
    { key: "qualified", label: "Qualified", value: 2710000, count: 71 },
    { key: "proposal", label: "Proposal", value: 2180000, count: 56 },
    { key: "negotiation", label: "Negotiation", value: 1860000, count: 47 },
    { key: "won", label: "Won", value: 1524000, count: 45 },
  ];

  const FOLLOW_UPS = [
    { due: d(2026, 11, 28), what: "Send revised quote", on: "Loyalty program build", who: "JL", overdue: true },
    { due: d(2026, 12, 3), what: "Call about budget sign-off", on: "Dana Shah", who: "DS", overdue: true },
    { due: d(2026, 12, 8), what: "Prepare for negotiation call", on: "Multi-site rollout", who: "TH" },
    { due: d(2026, 12, 9), what: "Email two case studies", on: "Priya Okafor", who: "PO" },
    { due: d(2026, 12, 11), what: "Check legal review status", on: "Telehealth expansion", who: "AK" },
  ];

  const ACTIVITY = [
    { type: "call", when: "Dec 5, 3:40 PM", text: "Call with Tom Hale about rollout dates", on: "Multi-site rollout" },
    { type: "stage", when: "Dec 4, 11:12 AM", text: "Moved from Proposal to Negotiation", on: "Carrier portal" },
    { type: "email", when: "Dec 4, 9:05 AM", text: "Sent security questionnaire to Elena Voss", on: "Security review" },
    { type: "stage", when: "Dec 2, 4:30 PM", text: "Moved from Negotiation to Won", on: "Cloud migration" },
    { type: "note", when: "Dec 2, 10:18 AM", text: "Budget approved for Q1, waiting on procurement", on: "ERP integration" },
    { type: "stage", when: "Dec 1, 2:02 PM", text: "Moved from Qualified to Proposal", on: "Compliance reporting suite" },
  ];

  // ---------- formatting ----------
  const fmtUSD = (n, short) => {
    if (short) {
      if (n >= 1e6) return "$" + (n / 1e6).toFixed(n >= 1e7 ? 0 : 2).replace(/\.?0+$/, "") + "M USD";
      if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K USD";
    }
    return "$" + Math.round(n).toLocaleString("en-US") + " USD";
  };
  const fmtAxis = (n) => (n >= 1e6 ? "$" + (n / 1e6).toFixed(1) + "M" : "$" + Math.round(n / 1e3) + "K");
  const fmtK = (n) => fmtAxis(n) + " USD";
  const fmtDate = (dt) => dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const fmtShort = (dt) => dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
  const openDeals = DEALS.filter((x) => x.isOpen);
  const TOTALS = {
    openValue: sum(openDeals, (x) => x.value),
    openCount: openDeals.length,
    expected: sum(openDeals, (x) => x.expected),
    wonThisMonth: REVENUE_WON[11],
    wonLastMonth: REVENUE_WON[10],
    dealsWonThisMonth: DEALS_WON[11],
    winRate90: 67,
  };
  const byStage = (key) => DEALS.filter((x) => x.stage === key);
  const stageTotals = (key) => {
    const a = byStage(key);
    return { count: a.length, value: sum(a, (x) => x.value), expected: sum(a, (x) => x.expected) };
  };

  // ---------- charts (plain SVG strings) ----------
  const niceMax = (v) => {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    return Math.ceil(v / p / 0.5) * 0.5 * p;
  };

  function lineChart(o) {
    const { w, h, values, labels } = o;
    const pad = { l: o.padL ?? 52, r: 16, t: 14, b: 28 };
    const max = niceMax(Math.max(...values) * 1.05);
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const x = (i) => pad.l + (iw * i) / (values.length - 1);
    const y = (v) => pad.t + ih - (ih * v) / max;
    const grid = o.grid || "var(--divider)", axis = o.axis || "var(--ink-3)";
    const color = o.color || "var(--sea)";
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" role="img" aria-label="${o.label || "Line chart"}">`;
    s += `<defs><linearGradient id="${o.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.fillColor || "#06D6A0"}" stop-opacity="${o.fillOpacity ?? 0.22}"/><stop offset="1" stop-color="${o.fillColor || "#06D6A0"}" stop-opacity="0"/></linearGradient></defs>`;
    for (let i = 0; i <= 5; i++) {
      const v = (max * i) / 5, yy = y(v);
      s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${yy}" y2="${yy}" stroke="${grid}" stroke-width="1"/>`;
      s += `<text x="${pad.l - 10}" y="${yy + 4}" text-anchor="end" font-size="11" fill="${axis}" font-family="JetBrains Mono">${fmtAxis(v)}</text>`;
    }
    labels.forEach((l, i) => (s += `<text x="${x(i)}" y="${h - 8}" text-anchor="middle" font-size="11" fill="${axis}">${l}</text>`));
    const pts = values.map((v, i) => [x(i), y(v)]);
    const path = smooth(pts);
    s += `<path d="${path} L ${x(values.length - 1)} ${pad.t + ih} L ${x(0)} ${pad.t + ih} Z" fill="url(#${o.id})"/>`;
    s += `<path d="${path}" fill="none" stroke="${color}" stroke-width="${o.stroke || 2.5}" stroke-linecap="round"/>`;
    if (o.dots !== false) pts.forEach(([px, py], i) => {
      const last = i === pts.length - 1;
      s += `<circle cx="${px}" cy="${py}" r="${last ? 5 : 3}" fill="${last ? color : o.dotFill || "#fff"}" stroke="${color}" stroke-width="2"/>`;
    });
    if (o.highlight != null) {
      const i = o.highlight, [px, py] = pts[i];
      s += `<line x1="${px}" x2="${px}" y1="${py}" y2="${pad.t + ih}" stroke="${color}" stroke-dasharray="3 3" opacity=".6"/>`;
      const tw = 150, tx = Math.min(px - tw / 2, w - pad.r - tw);
      s += `<g transform="translate(${tx},${py - 58})"><rect width="${tw}" height="44" rx="8" fill="${o.tipBg || "var(--midnight)"}"/><text x="12" y="18" font-size="11" fill="${o.tipFg2 || "var(--mist)"}">${o.tipLabel}</text><text x="12" y="35" font-size="13" font-weight="600" fill="${o.tipFg || "#fff"}" font-family="JetBrains Mono">${fmtUSD(values[i])}</text></g>`;
    }
    return s + "</svg>";
  }
  function smooth(p) {
    let d = `M ${p[0][0]} ${p[0][1]}`;
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      const t = 0.18;
      d += ` C ${p1[0] + (p2[0] - p0[0]) * t} ${p1[1] + (p2[1] - p0[1]) * t}, ${p2[0] - (p3[0] - p1[0]) * t} ${p2[1] - (p3[1] - p1[1]) * t}, ${p2[0]} ${p2[1]}`;
    }
    return d;
  }

  function barChart(o) {
    const { w, h, a, b, labels } = o;
    const pad = { l: 30, r: 8, t: 12, b: 28 };
    const max = Math.max(...a, ...b) + 1;
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const slot = iw / labels.length, bw = Math.min(12, slot / 3.2), gap = 3;
    const y = (v) => pad.t + ih - (ih * v) / max;
    const axis = o.axis || "var(--ink-3)", grid = o.grid || "var(--divider)";
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Deals won and lost by month">`;
    for (let i = 0; i <= max; i += 2) {
      s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(i)}" y2="${y(i)}" stroke="${grid}"/>`;
      s += `<text x="${pad.l - 8}" y="${y(i) + 4}" text-anchor="end" font-size="11" fill="${axis}" font-family="JetBrains Mono">${i}</text>`;
    }
    labels.forEach((l, i) => {
      const cx = pad.l + slot * i + slot / 2;
      const r = Math.min(4, bw / 2);
      s += `<rect x="${cx - bw - gap / 2}" y="${y(a[i])}" width="${bw}" height="${pad.t + ih - y(a[i])}" rx="${r}" fill="${o.colorA || "var(--sea)"}"/>`;
      s += `<rect x="${cx + gap / 2}" y="${y(b[i])}" width="${bw}" height="${pad.t + ih - y(b[i])}" rx="${r}" fill="${o.colorB || "var(--mist)"}"/>`;
      s += `<text x="${cx}" y="${h - 8}" text-anchor="middle" font-size="11" fill="${axis}">${l}</text>`;
    });
    return s + "</svg>";
  }

  // Tapered funnel drawn as stacked trapezoids.
  function funnelSVG(o) {
    const { w, h } = o;
    const n = FUNNEL.length, rowH = h / n, max = FUNNEL[0].value;
    const minW = 0.22;
    const widthAt = (v) => w * (minW + (1 - minW) * (v / max));
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Sales funnel">`;
    FUNNEL.forEach((f, i) => {
      const st = STAGES.find((x) => x.key === f.key);
      const top = widthAt(f.value), bot = i < n - 1 ? widthAt(FUNNEL[i + 1].value) : top * 0.9;
      const y0 = i * rowH + 2, y1 = (i + 1) * rowH - 2;
      s += `<path d="M ${(w - top) / 2} ${y0} L ${(w + top) / 2} ${y0} L ${(w + bot) / 2} ${y1} L ${(w - bot) / 2} ${y1} Z" fill="${st.bg}" />`;
      s += `<text x="${w / 2}" y="${(y0 + y1) / 2 + 5}" text-anchor="middle" font-size="13" font-weight="600" fill="${st.fg}">${fmtK(f.value)}</text>`;
    });
    return s + "</svg>";
  }

  window.MOCK = {
    TODAY, STAGES, OPEN, CONTACTS, DEALS, MORE_CLOSED, MONTHS, REVENUE_WON, DEALS_WON, DEALS_LOST,
    FUNNEL, FOLLOW_UPS, ACTIVITY, TOTALS, byStage, stageTotals,
    fmtUSD, fmtK, fmtAxis, fmtDate, fmtShort, lineChart, barChart, funnelSVG,
    stage: (k) => STAGES.find((s) => s.key === k),
  };
})();
