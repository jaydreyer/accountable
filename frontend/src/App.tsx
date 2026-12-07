import { Outlet, Route, Routes, useLocation } from "react-router";
import { useEffect } from "react";
import { StagesProvider } from "./api/stages";
import { Sidebar } from "./components/layout/Sidebar";
import { ContactPage } from "./pages/ContactPage";
import { Contacts } from "./pages/Contacts";
import { Dashboard } from "./pages/Dashboard";
import { DealPage } from "./pages/DealPage";
import { Deals } from "./pages/Deals";
import { NotFound } from "./pages/NotFound";
import { OrganizationPage } from "./pages/OrganizationPage";
import { Organizations } from "./pages/Organizations";
import { Pipeline } from "./pages/Pipeline";

const TITLES: [RegExp, string][] = [
  [/^\/$/, "Dashboard"],
  [/^\/organizations/, "Organizations"],
  [/^\/contacts/, "Contacts"],
  [/^\/deals/, "Deals"],
  [/^\/pipeline/, "Pipeline"],
];

function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    const section = TITLES.find(([pattern]) => pattern.test(pathname))?.[1];
    document.title = section ? `${section} · Accountable` : "Accountable";
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="app">
      <Sidebar />
      <main className="main">
        <StagesProvider>
          <Outlet />
        </StagesProvider>
      </main>
    </div>
  );
}

/** G1, G7: five sections, each page with its own URL. */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="organizations" element={<Organizations />} />
        <Route path="organizations/:organizationId" element={<OrganizationPage />} />
        <Route path="contacts" element={<Contacts />} />
        <Route path="contacts/:contactId" element={<ContactPage />} />
        <Route path="deals" element={<Deals />} />
        <Route path="deals/:dealId" element={<DealPage />} />
        <Route path="pipeline" element={<Pipeline />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
