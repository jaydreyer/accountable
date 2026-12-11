import { QueryClient, QueryClientProvider, type DefaultOptions } from "@tanstack/react-query";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

import { MissingRecord } from "./components/MissingRecord";
import { Shell } from "./components/Shell";
import { SignIn } from "./components/SignIn";
import { Contact } from "./crm/pages/Contact";
import { Dashboard } from "./crm/pages/Dashboard";
import { Contacts } from "./crm/pages/Contacts";
import { Deal } from "./crm/pages/Deal";
import { Deals } from "./crm/pages/Deals";
import { Organization } from "./crm/pages/Organization";
import { Organizations } from "./crm/pages/Organizations";
import { Pipeline } from "./crm/pages/Pipeline";
import { Search } from "./crm/Search";
import { useMe, useMeta } from "./crm/queries";
import { useTheme } from "./lib/mode";
import { onSignedOut, useSessionState } from "./lib/session";

// The backend is on this computer, so losing Wi-Fi must not pause anything.
export const queryDefaults: DefaultOptions = {
  queries: { networkMode: "always", retry: false, refetchOnWindowFocus: true },
  mutations: { networkMode: "always" },
};

function newQueryClient() {
  return new QueryClient({ defaultOptions: queryDefaults });
}

let queryClient = newQueryClient();

/** The query client of whoever is signed in now. Each sign-in gets a new one. */
export function currentQueryClient() {
  return queryClient;
}

/**
 * The next person to sign in on this browser sees nothing of the last one's screens (U6).
 * A move or other write still on its way holds the old client, so whatever it puts
 * back when it finishes goes into a client nobody shows.
 */
onSignedOut(() => {
  const old = queryClient;
  queryClient = newQueryClient();
  void old.cancelQueries();
  old.clear();
});

function AppShell() {
  useMeta(); // Fetched early, because it never changes and forms need it straight away.
  const me = useMe();
  return <Shell search={<Search />} person={me.data} />;
}

const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: "/", element: <Dashboard /> },
      { path: "/organizations", element: <Organizations /> },
      { path: "/organizations/:id", element: <Organization /> },
      { path: "/contacts", element: <Contacts /> },
      { path: "/contacts/:id", element: <Contact /> },
      { path: "/deals", element: <Deals /> },
      { path: "/deals/:id", element: <Deal /> },
      { path: "/pipeline", element: <Pipeline /> },
      { path: "*", element: <MissingRecord word="page" to="/" section="Dashboard" /> },
    ],
  },
]);

/**
 * Signed out, every address shows the sign-in screen. The router keeps the address,
 * so signing in opens the page that was asked for (U1).
 */
export function App() {
  const session = useSessionState();
  // Above the sign-in switch, so the theme keeps following the device while signed out.
  useTheme();
  // Reading the remembered session takes a moment, so there's nothing to show yet.
  if (session === "loading") return null;
  return (
    <QueryClientProvider client={currentQueryClient()}>
      {session === "signed-in" ? <RouterProvider router={router} /> : <SignIn />}
    </QueryClientProvider>
  );
}
