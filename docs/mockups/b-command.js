function renderRail(active) {
  const items = [["dashboard", "Dashboard"], ["orgs", "Organizations"], ["contacts", "Contacts"], ["deals", "Deals"], ["pipeline", "Pipeline"]];
  document.getElementById("rail").innerHTML = `<div class="mark">A</div>` +
    items.map(([k, l]) => `<a href="#" class="${k === active ? "active" : ""}" title="${l}" aria-label="${l}">${ICON(k, 20)}</a>`).join("");
}
