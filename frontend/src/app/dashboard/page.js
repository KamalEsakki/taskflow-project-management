"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function DashboardRedirectPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role === "admin") {
      router.replace("/dashboard/admin");
    } else if (user.role === "project_manager") {
      router.replace("/dashboard/manager");
    } else {
      router.replace("/dashboard/developer");
    }
  }, [user, loading, router]);

  return <div className="loading-state">Loading dashboard...</div>;
}
