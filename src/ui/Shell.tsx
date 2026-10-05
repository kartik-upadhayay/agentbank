import { NavLink, Outlet } from "react-router";
import { Logo } from "./Logo";
import { Byline } from "./Byline";

const NAV = [
  { to: "/", label: "Console", end: true },
  { to: "/mandate", label: "Mandate" },
  { to: "/arena", label: "Arena" },
  { to: "/audit", label: "Audit" },
  { to: "/bench", label: "Bench" },
  { to: "/how", label: "How it works" },
];

export function Shell() {
  return (
    <div className="flex min-h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-8 border-b border-rule px-4 lg:px-6">
        <NavLink to="/" className="flex items-center gap-2.5" aria-label="AgentBank home">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">AgentBank</span>
        </NavLink>
        <nav className="flex gap-1 overflow-x-auto text-sm" aria-label="Main">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-3 py-1.5 transition-colors ${
                  isActive ? "bg-panel text-text" : "text-muted hover:text-text"
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div id="topbar-slot" className="ml-auto hidden items-center gap-3 lg:flex" />
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <Byline />
    </div>
  );
}
