"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ActivityFeed } from "@/components/ActivityFeed";
import { BarChart, DonutChart } from "@/components/Charts";
import { apiRequest } from "@/lib/api";

export default function AdminDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <AdminDashboardContent />
    </ProtectedRoute>
  );
}

function AdminDashboardContent() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/api/dashboard/admin")
      .then(setStats)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading-state">Loading organization overview...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!stats) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Control Center</h1>
          <p className="page-subtitle">Manage users, oversee all projects, and monitor team performance.</p>
        </div>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <Link href="/users" className="btn btn-primary">
            Manage Users
          </Link>
          <Link href="/projects" className="btn btn-secondary">
            Manage Projects
          </Link>
          <Link href="/tasks" className="btn btn-secondary">
            All Tasks
          </Link>
        </div>
      </div>

      <section className="stats-grid" aria-label="Organization metrics">
        <div className="stat-card">
          <div className="stat-label">Total Users</div>
          <div className="stat-value">{stats.total_users ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Projects</div>
          <div className="stat-value">{stats.total_projects}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Tasks</div>
          <div className="stat-value">{stats.total_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Completed</div>
          <div className="stat-value success">{stats.completed_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Overdue</div>
          <div className="stat-value danger">{stats.overdue_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Hours (Logged / Est)</div>
          <div className="stat-value">
            {stats.total_logged_hours}h / {stats.total_estimated_hours}h
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Overall Completion</div>
          <div className="stat-value">{stats.completion_percentage}%</div>
        </div>
      </section>

      <section className="charts-grid" aria-label="Organization charts">
        <DonutChart title="Organization Tasks by Status" data={stats.status_breakdown} />
        <BarChart title="Organization Tasks by Priority" data={stats.priority_breakdown} />
      </section>

      <div className="two-col-grid">
        <section className="card">
          <h2 className="card-title">Team Performance (Developers)</h2>
          {stats.team_performance.length === 0 ? (
            <div className="empty-state">No active developers found.</div>
          ) : (
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Team performance table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Developer</th>
                    <th>Assigned</th>
                    <th>Completed</th>
                    <th>Overdue</th>
                    <th>Logged / Est</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.team_performance.map((member) => (
                    <tr key={member.user_id}>
                      <td data-label="Developer">{member.full_name}</td>
                      <td data-label="Assigned">{member.assigned_tasks}</td>
                      <td data-label="Completed">{member.completed_tasks}</td>
                      <td data-label="Overdue">{member.overdue_tasks}</td>
                      <td data-label="Logged / Est">
                        {member.logged_hours}h / {member.estimated_hours}h
                      </td>
                      <td data-label="Rate">{member.completion_rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">Project Progress</h2>
          {stats.project_progress.length === 0 ? (
            <div className="empty-state">No projects created yet.</div>
          ) : (
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Project progress table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Done</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.project_progress.map((item) => (
                    <tr key={item.project_id}>
                      <td data-label="Project">
                        <Link href={`/projects/${item.project_id}`}>{item.project_name}</Link>
                      </td>
                      <td data-label="Done">
                        {item.completed_tasks}/{item.total_tasks}
                      </td>
                      <td data-label="Rate">{item.completion_rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ActivityFeed
        title="Recent Developer Updates &amp; Comments"
        items={stats.recent_activities}
      />
    </div>
  );
}
