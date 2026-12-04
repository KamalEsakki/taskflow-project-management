"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const dashboardHref =
    user?.role === "admin"
      ? "/dashboard/admin"
      : user?.role === "project_manager"
        ? "/dashboard/manager"
        : "/dashboard/developer";

  const navItems = [
    { href: dashboardHref, label: "Dashboard" },
    { href: "/projects", label: "Projects" },
    { href: "/tasks", label: "Tasks" },
    ...(user?.role === "admin" ? [{ href: "/users", label: "User Management" }] : []),
    { href: "/profile", label: "Profile" },
  ];

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${menuOpen ? "open" : ""}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />
      <aside className={`sidebar ${menuOpen ? "open" : ""}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="brand-mark">TF</div>
          <div>
            <div className="brand-title">TaskFlow</div>
            <span className="brand-sub">Project &amp; Team Hub</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link ${isActive ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {user && (
            <div className="user-chip">
              <div className="user-chip-name">{user.full_name}</div>
              <div className="user-chip-role">{user.role.replace("_", " ")}</div>
            </div>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label="Toggle navigation menu"
          >
            Menu
          </button>
          <div style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
            Signed in as <strong>{user?.full_name}</strong>
          </div>
        </header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
