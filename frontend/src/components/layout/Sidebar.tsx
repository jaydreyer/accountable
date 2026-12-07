import { NavLink } from "react-router";
import { Icon } from "../Icon";

const SECTIONS = [
  { to: "/", label: "Dashboard", icon: "dashboard", end: true },
  { to: "/organizations", label: "Organizations", icon: "orgs" },
  { to: "/contacts", label: "Contacts", icon: "contacts" },
  { to: "/deals", label: "Deals", icon: "deals" },
  { to: "/pipeline", label: "Pipeline", icon: "pipeline" },
];

export function Sidebar() {
  return (
    <nav className="sidebar" aria-label="Sections">
      <div className="wordmark">
        <span className="mark" aria-hidden="true">A</span>
        Accountable
      </div>
      {SECTIONS.map((s) => (
        <NavLink key={s.to} to={s.to} end={s.end} className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
          <Icon name={s.icon} />
          {s.label}
        </NavLink>
      ))}
      <div className="nav-foot">Sales CRM · local</div>
    </nav>
  );
}
