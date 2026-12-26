// Small SVG chart helpers shared by the mockups. The real app uses Recharts;
// these only draw what the mockups need, with the spec's mark rules.
(function () {
  function niceMax(max, ticks) {
    const raw = max / ticks;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    return { top: step * ticks, step };
  }

  // Line chart with optional soft area. The last point can be drawn hollow (a month still in progress).
  function line(o) {
    const W = o.width, H = o.height, pad = { l: o.padLeft ?? 48, r: 16, t: 16, b: 28 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const ticks = o.ticks ?? 4;
    const { top, step } = niceMax(Math.max(...o.data.map((d) => d.value)) * 1.08, ticks);
    const x = (i) => pad.l + (iw * i) / (o.data.length - 1);
    const y = (v) => pad.t + ih - (ih * v) / top;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" class="chart" role="img" aria-label="${o.label}">`;
    for (let i = 0; i <= ticks; i++) {
      const v = step * i, yy = y(v);
      s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}" stroke="${o.grid ?? "#E3EAEC"}" stroke-width="1"/>`;
      s += `<text x="${pad.l - 10}" y="${yy + 4}" text-anchor="end" class="axis">${o.yFormat(v)}</text>`;
    }
    o.data.forEach((d, i) => {
      s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="axis">${d.label}</text>`;
    });
    const pts = o.data.map((d, i) => [x(i), y(d.value)]);
    const path = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    if (o.area) {
      const id = "g" + Math.random().toString(36).slice(2, 8);
      s += `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.color}" stop-opacity=".28"/><stop offset="1" stop-color="${o.color}" stop-opacity="0"/></linearGradient></defs>`;
      s += `<path d="${path} L${pts.at(-1)[0]} ${pad.t + ih} L${pts[0][0]} ${pad.t + ih} Z" fill="url(#${id})"/>`;
    }
    s += `<path d="${path}" fill="none" stroke="${o.lineColor ?? o.color}" stroke-width="${o.stroke ?? 2.5}" stroke-linejoin="round" stroke-linecap="round"/>`;
    pts.forEach((p, i) => {
      const last = i === pts.length - 1;
      const hollow = last && o.partialLast;
      s += `<g><title>${o.data[i].label}: ${o.tipFormat(o.data[i].value)}${hollow ? " (month to date)" : ""}</title>`;
      s += `<circle cx="${p[0]}" cy="${p[1]}" r="14" fill="transparent"/>`;
      s += `<circle cx="${p[0]}" cy="${p[1]}" r="${o.dot ?? 4}" fill="${hollow ? "#fff" : (o.lineColor ?? o.color)}" stroke="${hollow ? (o.lineColor ?? o.color) : "#fff"}" stroke-width="2"/></g>`;
    });
    if (o.endLabel) {
      const p = pts.at(-1);
      s += `<text x="${p[0] - 10}" y="${p[1] - 12}" text-anchor="end" class="endlabel">${o.endLabel}</text>`;
    }
    return s + "</svg>";
  }

  // Grouped bars, one group per category, with a 2px gap between neighbours and 4px rounded tops.
  function bars(o) {
    const W = o.width, H = o.height, pad = { l: o.padLeft ?? 32, r: 8, t: 12, b: 28 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const ticks = o.ticks ?? 3;
    const max = Math.max(...o.series.flatMap((se) => se.values));
    const { top, step } = niceMax(Math.max(max, 1) * 1.05, ticks);
    const gw = iw / o.labels.length;
    const n = o.series.length;
    const bw = Math.min(o.barWidth ?? 12, (gw * 0.7 - (n - 1) * 2) / n);
    const y = (v) => pad.t + ih - (ih * v) / top;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" class="chart" role="img" aria-label="${o.label}">`;
    for (let i = 0; i <= ticks; i++) {
      const v = step * i, yy = y(v);
      s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}" stroke="#E3EAEC"/>`;
      s += `<text x="${pad.l - 8}" y="${yy + 4}" text-anchor="end" class="axis">${o.yFormat ? o.yFormat(v) : v}</text>`;
    }
    o.labels.forEach((lab, gi) => {
      const gx = pad.l + gw * gi + gw / 2;
      const total = n * bw + (n - 1) * 2;
      let tip = lab + ": " + o.series.map((se) => se.name + " " + se.values[gi]).join(", ");
      s += `<g><title>${tip}</title><rect x="${gx - gw / 2}" y="${pad.t}" width="${gw}" height="${ih}" fill="transparent"/>`;
      o.series.forEach((se, si) => {
        const v = se.values[gi];
        if (!v) return;
        const bx = gx - total / 2 + si * (bw + 2), by = y(v), bh = pad.t + ih - by;
        const r = Math.min(4, bw / 2, bh);
        s += `<path d="M${bx} ${by + bh} V${by + r} Q${bx} ${by} ${bx + r} ${by} H${bx + bw - r} Q${bx + bw} ${by} ${bx + bw} ${by + r} V${by + bh} Z" fill="${se.color}"/>`;
      });
      s += `</g><text x="${gx}" y="${H - 8}" text-anchor="middle" class="axis">${lab}</text>`;
    });
    return s + "</svg>";
  }

  // A tiny sparkline for headline tiles.
  function spark(values, color, w = 96, h = 28) {
    const max = Math.max(...values), min = Math.min(...values);
    const pts = values.map((v, i) => [(w * i) / (values.length - 1), h - 3 - ((h - 6) * (v - min)) / (max - min || 1)]);
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts.at(-1)[0] - 2}" cy="${pts.at(-1)[1]}" r="3" fill="${color}"/></svg>`;
  }

  // Lucide-style icons, inline so the mockups work offline apart from fonts.
  const P = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    handshake: '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8"/>',
    kanban: '<path d="M6 5v11M12 5v6M18 5v14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    note: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/>',
    stage: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  };
  const icon = (name, size = 18, cls = "") =>
    `<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;

  window.CHART = { line, bars, spark, icon };
})();
