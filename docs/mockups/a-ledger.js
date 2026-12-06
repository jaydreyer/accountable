function renderSidebar() {
  const el = document.getElementById("sidebar");
  const active = el.dataset.active;
  const items = [["dashboard", "Dashboard"], ["orgs", "Organizations"], ["contacts", "Contacts"], ["deals", "Deals"], ["pipeline", "Pipeline"]];
  el.innerHTML = `<div class="wordmark"><span class="mark">A</span>Accountable</div>` +
    items.map(([k, l]) => `<a class="nav-item ${k === active ? "active" : ""}" href="#">${ICON(k, 18)}${l}</a>`).join("") +
    `<div class="nav-foot">Sales CRM · local</div>`;
}
