// Shared sample data and helpers for the three mockups.
// "Today" is fixed at Saturday 26 December 2026 so every mockup shows the same figures.
(function () {
  const TODAY = new Date(2026, 11, 26);

  const STAGES = [
    { key: "new", label: "New", prob: 10, color: "#06D6A0", tint: "rgba(6,214,160,.16)", text: "#037C5C", open: true },
    { key: "qualified", label: "Qualified", prob: 25, color: "#FFC145", tint: "rgba(255,193,69,.22)", text: "#896825", open: true },
    { key: "proposal", label: "Proposal", prob: 50, color: "#F78C6B", tint: "rgba(247,140,107,.18)", text: "#A05A45", open: true },
    { key: "negotiation", label: "Negotiation", prob: 75, color: "#118AB2", tint: "rgba(17,138,178,.14)", text: "#0E7699", open: true },
    { key: "won", label: "Won", prob: 100, color: "#073B4C", tint: "rgba(7,59,76,.10)", text: "#073B4C", open: false },
    { key: "lost", label: "Lost", prob: 0, color: "#9AAEB4", tint: "rgba(154,174,180,.22)", text: "#5B7A85", open: false },
  ];

  // [name, organization, main contact, stage, value, close date (y, m 1-12, d), lost reason]
  const rows = [
    ["Fraud analytics pilot", "Orbital Payments", "Aisha Okafor", "new", 42000, [2027, 2, 12]],
    ["Asset management rollout", "Riverbend Studios", "Chloe Adams", "new", 27000, [2027, 2, 27]],
    ["Document workflow", "Summit Legal", "Owen Price", "new", 35000, [2027, 3, 18]],
    ["LMS integration", "Vantage Schools", "Raj Patel", "new", 18500, [2027, 3, 3]],
    ["Store operations dashboard", "Fieldstone Foods", "Maya Torres", "new", 12000, [2027, 1, 30]],

    ["Compliance reporting suite", "Halcyon Bank", "Marcus Lee", "qualified", 120000, [2027, 2, 20]],
    ["Patient intake portal", "Kestrel Clinics", "Sam Novak", "qualified", 64000, [2027, 1, 22]],
    ["Dealer portal", "Ironbridge Tools", "Ben Carter", "qualified", 48000, [2026, 12, 18]],
    ["Ad operations automation", "Lumen Media", "Grace Kim", "qualified", 31500, [2027, 2, 6]],
    ["Client reporting", "Pinecrest Advisors", "Hannah Cole", "qualified", 22000, [2027, 1, 15]],

    ["Fleet tracking platform", "Northwind Freight", "Dana Whitfield", "proposal", 185000, [2027, 1, 28]],
    ["Data warehouse migration", "Brightline Health", "Elena Ruiz", "proposal", 96000, [2026, 12, 12]],
    ["Route optimisation", "Bluewater Logistics", "Leo Martins", "proposal", 74000, [2027, 2, 14]],
    ["Quality tracking", "Atlas Fabrication", "Tom Becker", "proposal", 55000, [2026, 12, 20]],
    ["Analytics add-on", "Meridian Learning", "Nina Shah", "proposal", 28000, [2027, 1, 9]],

    ["Loyalty platform renewal", "Copperleaf Retail", "Priya Raman", "negotiation", 140000, [2027, 1, 6]],
    ["Data residency add-on", "Halcyon Bank", "Marcus Lee", "negotiation", 46000, [2026, 12, 30]],
    ["Scheduling module", "Kestrel Clinics", "Sam Novak", "negotiation", 38000, [2027, 1, 12]],
    ["Support plan upgrade", "Orbital Payments", "Aisha Okafor", "negotiation", 24000, [2026, 12, 22]],
    ["Analytics expansion", "Lumen Media", "Grace Kim", "negotiation", 19500, [2027, 1, 20]],

    ["Onboarding package", "Pinecrest Advisors", "Hannah Cole", "won", 16000, [2026, 12, 15]],
    ["Driver mobile app", "Northwind Freight", "Dana Whitfield", "won", 58000, [2026, 12, 4]],
    ["POS integration", "Copperleaf Retail", "Priya Raman", "won", 42000, [2026, 11, 6]],
    ["Reporting module", "Brightline Health", "Elena Ruiz", "won", 19000, [2026, 11, 21]],
    ["Inventory sync", "Fieldstone Foods", "Maya Torres", "won", 21000, [2026, 10, 24]],
    ["Plant dashboards", "Atlas Fabrication", "Tom Becker", "won", 36500, [2026, 10, 9]],

    ["Render farm tooling", "Riverbend Studios", "Chloe Adams", "lost", 48000, [2026, 12, 10], "Chose a cheaper vendor"],
    ["E-billing", "Summit Legal", "Owen Price", "lost", 26000, [2026, 11, 14], "Budget frozen until next year"],
  ];

  const deals = rows.map((r, i) => {
    const stage = STAGES.find((s) => s.key === r[3]);
    const close = new Date(r[5][0], r[5][1] - 1, r[5][2]);
    return {
      id: i + 1, name: r[0], org: r[1], contact: r[2], stage: r[3], value: r[4],
      prob: stage.prob, close, lostReason: r[6] || null,
      late: stage.open && close < TODAY,
    };
  });

  // Rolling 12 months ending with December 2026.
  const months = [
    ["Jan", 1, 42000, 0], ["Feb", 1, 28000, 1], ["Mar", 2, 65000, 0], ["Apr", 1, 88000, 1],
    ["May", 2, 54000, 0], ["Jun", 1, 120000, 1], ["Jul", 1, 31000, 0], ["Aug", 2, 97000, 1],
    ["Sep", 1, 45000, 1], ["Oct", 2, 57500, 0], ["Nov", 2, 61000, 1], ["Dec", 2, 74000, 1],
  ].map(([m, wonCount, wonValue, lostCount]) => ({ m, wonCount, wonValue, lostCount }));

  const followUps = [
    { date: new Date(2026, 11, 19), text: "Book the technical review with IT", contact: "Elena Ruiz", deal: "Data warehouse migration", type: "call" },
    { date: new Date(2026, 11, 22), text: "Send revised pricing for 3-year term", contact: "Dana Whitfield", deal: "Fleet tracking platform", type: "email" },
    { date: new Date(2026, 11, 23), text: "Chase the signed order form", contact: "Aisha Okafor", deal: "Support plan upgrade", type: "email" },
    { date: new Date(2026, 11, 24), text: "Return the security questionnaire", contact: "Tom Becker", deal: "Quality tracking", type: "note" },
    { date: new Date(2026, 11, 29), text: "Call about renewal terms and discount", contact: "Priya Raman", deal: "Loyalty platform renewal", type: "call" },
    { date: new Date(2026, 11, 30), text: "Share the data residency summary", contact: "Marcus Lee", deal: "Data residency add-on", type: "email" },
    { date: new Date(2027, 0, 5), text: "Demo the scheduling module to clinic leads", contact: "Sam Novak", deal: "Scheduling module", type: "call" },
    { date: new Date(2027, 0, 7), text: "Follow up on the intro call", contact: "Owen Price", deal: "Document workflow", type: "email" },
  ].map((f) => ({ ...f, overdue: f.date < TODAY }));

  const recent = [
    { when: "10:42", day: "Today", kind: "stage", text: "Moved from Proposal to Negotiation", deal: "Data residency add-on", org: "Halcyon Bank", to: "negotiation" },
    { when: "09:15", day: "Today", kind: "call", text: "Called Priya about renewal terms. Wants a 3-year option.", deal: "Loyalty platform renewal", org: "Copperleaf Retail" },
    { when: "16:20", day: "Yesterday", kind: "email", text: "Sent the revised proposal to Leo", deal: "Route optimisation", org: "Bluewater Logistics" },
    { when: "11:05", day: "Dec 24", kind: "note", text: "Atlas want single sign-on in phase one", deal: "Quality tracking", org: "Atlas Fabrication" },
    { when: "14:30", day: "Dec 23", kind: "call", text: "Aisha says legal is reviewing the order form", deal: "Support plan upgrade", org: "Orbital Payments" },
    { when: "10:00", day: "Dec 22", kind: "stage", text: "Moved from Proposal to Negotiation", deal: "Scheduling module", org: "Kestrel Clinics", to: "negotiation" },
    { when: "15:45", day: "Dec 22", kind: "email", text: "Sent the intro deck to Grace", deal: "Analytics expansion", org: "Lumen Media" },
    { when: "09:30", day: "Dec 19", kind: "note", text: "Elena moves to a new role in February", deal: "Data warehouse migration", org: "Brightline Health" },
    { when: "13:10", day: "Dec 18", kind: "stage", text: "Moved from New to Qualified", deal: "Ad operations automation", org: "Lumen Media", to: "qualified" },
    { when: "17:00", day: "Dec 15", kind: "stage", text: "Moved from Negotiation to Won", deal: "Onboarding package", org: "Pinecrest Advisors", to: "won" },
  ];

  // ---------- helpers ----------
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const money = (v) => usd.format(v);
  const compact = (v) => {
    if (v >= 1e6) return "$" + (v / 1e6).toFixed(v >= 1e7 ? 0 : 2).replace(/\.?0+$/, "") + "M";
    if (v >= 1e3) return "$" + (v / 1e3).toFixed(v >= 1e5 ? 0 : 1).replace(/\.0$/, "") + "K";
    return "$" + v;
  };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const date = (d) => {
    const diff = Math.round((d - TODAY) / 864e5);
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    if (diff === -1) return "Yesterday";
    return MON[d.getMonth()] + " " + d.getDate() + (Math.abs(diff) > 300 ? ", " + d.getFullYear() : "");
  };
  const expected = (d) => Math.round((d.value * d.prob) / 100);
  const stage = (k) => STAGES.find((s) => s.key === k);
  const initials = (n) => n.split(" ").map((p) => p[0]).join("").slice(0, 2);

  const open = deals.filter((d) => stage(d.stage).open);
  const totals = {
    openCount: open.length,
    openValue: open.reduce((a, d) => a + d.value, 0),
    expected: open.reduce((a, d) => a + expected(d), 0),
    wonThisMonth: months[11].wonValue,
    wonThisMonthCount: months[11].wonCount,
    wonLastMonth: months[10].wonValue,
    winRate: (() => {
      const w = months.reduce((a, m) => a + m.wonCount, 0);
      const l = months.reduce((a, m) => a + m.lostCount, 0);
      return w / (w + l);
    })(),
    lateCount: open.filter((d) => d.late).length,
    overdueCount: followUps.filter((f) => f.overdue).length,
  };

  // Funnel: value of deals at that stage or any later open stage, plus Won (last 12 months). Lost left out.
  const order = ["new", "qualified", "proposal", "negotiation"];
  const wonYear = months.reduce((a, m) => a + m.wonValue, 0);
  const wonYearCount = months.reduce((a, m) => a + m.wonCount, 0);
  const funnel = order.map((k, i) => {
    const later = open.filter((d) => order.indexOf(d.stage) >= i);
    return { key: k, label: stage(k).label, value: later.reduce((a, d) => a + d.value, 0) + wonYear, count: later.length + wonYearCount };
  });
  funnel.push({ key: "won", label: "Won", value: wonYear, count: wonYearCount });

  const byStage = STAGES.map((s) => {
    const ds = deals.filter((d) => d.stage === s.key);
    return { ...s, deals: ds, count: ds.length, value: ds.reduce((a, d) => a + d.value, 0), expected: ds.reduce((a, d) => a + expected(d), 0) };
  });

  window.ACC = { TODAY, STAGES, deals, months, followUps, recent, totals, funnel, byStage, money, compact, date, expected, stage, initials };
})();
