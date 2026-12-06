function renderSide(active) {
  const items = [["dashboard", "Dashboard"], ["pipeline", "Pipeline"], ["deals", "Deals"], ["orgs", "Organizations"], ["contacts", "Contacts"]];
  const M = MOCK;
  document.getElementById("side").innerHTML =
    `<div class="brand"><span class="mark">A</span>Accountable</div>` +
    `<div class="section">Overview</div>` +
    items.slice(0, 2).map(([k, l]) => `<a href="#" class="${k === active ? "active" : ""}">${ICON(k, 18)}${l}</a>`).join("") +
    `<div class="section">Records</div>` +
    items.slice(2).map(([k, l]) => `<a href="#" class="${k === active ? "active" : ""}">${ICON(k, 18)}${l}</a>`).join("") +
    `<div class="foot">Expected revenue<b>${M.fmtUSD(M.TOTALS.expected, true)}</b>across ${M.TOTALS.openCount} open deals</div>`;
}
