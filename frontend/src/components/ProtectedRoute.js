"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { AppShell } from "@/components/AppShell";

export function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      router.replace("/dashboard");
    }
  }, [user, loading, allowedRoles, router]);

  if (loading || !user) {
    return <div className="loading-state">Loading workspace...</div>;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <div className="loading-state">Redirecting to your dashboard...</div>;
  }

  return <AppShell>{children}</AppShell>;
}
