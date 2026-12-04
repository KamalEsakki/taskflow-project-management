"use client";

import { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Modal } from "@/components/Modal";
import { Pagination } from "@/components/Pagination";
import { apiRequest } from "@/lib/api";

export default function UsersPage() {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <UsersContent />
    </ProtectedRoute>
  );
}

function UsersContent() {
  const [data, setData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formState, setFormState] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "developer",
    is_active: true,
  });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "10" });
      if (search.trim()) params.set("search", search.trim());
      if (roleFilter) params.set("role", roleFilter);
      const res = await apiRequest(`/api/users?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormState({ full_name: "", email: "", password: "", role: "developer", is_active: true });
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setFormState({
      full_name: user.full_name,
      email: user.email,
      password: "",
      role: user.role,
      is_active: user.is_active,
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      if (editingUser) {
        await apiRequest(`/api/users/${editingUser.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            full_name: formState.full_name,
            role: formState.role,
            is_active: formState.is_active,
          }),
        });
      } else {
        await apiRequest("/api/users", {
          method: "POST",
          body: JSON.stringify(formState),
        });
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (userId) => {
    if (!window.confirm("Delete this user account? This action cannot be undone.")) return;
    try {
      await apiRequest(`/api/users/${userId}`, { method: "DELETE" });
      await loadUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">Register team members, assign roles, and manage access.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          + Add User
        </button>
      </div>

      <search>
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadUsers();
          }}
        >
          <input
            type="search"
            className="toolbar-search"
            placeholder="Search by name or email..."
            aria-label="Search users"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            className="toolbar-select"
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="project_manager">Project Manager</option>
            <option value="developer">Developer</option>
          </select>
        </form>
      </search>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="loading-state">Loading users...</div>
      ) : data.items.length === 0 ? (
        <div className="card empty-state">No users match your search criteria.</div>
      ) : (
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Users table">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.id}>
                  <td data-label="Name">{u.full_name}</td>
                  <td data-label="Email">{u.email}</td>
                  <td data-label="Role" style={{ textTransform: "capitalize" }}>
                    {u.role.replace("_", " ")}
                  </td>
                  <td data-label="Status">
                    <span className={`badge ${u.is_active ? "badge-completed" : "badge-critical"}`}>
                      {u.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div style={{ display: "flex", gap: "0.45rem" }}>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditModal(u)}>
                        Edit
                      </button>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(u.id)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={data.page} totalPages={data.total_pages} total={data.total} onPageChange={setPage} />

      <Modal open={modalOpen} title={editingUser ? "Edit User" : "Register New User"} onClose={() => setModalOpen(false)}>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        <form onSubmit={handleSave}>
          <div className="form-group">
            <label htmlFor="user-name">Full Name</label>
            <input
              id="user-name"
              type="text"
              required
              minLength={2}
              value={formState.full_name}
              onChange={(e) => setFormState((s) => ({ ...s, full_name: e.target.value }))}
            />
          </div>

          {!editingUser && (
            <>
              <div className="form-group">
                <label htmlFor="user-email">Email</label>
                <input
                  id="user-email"
                  type="email"
                  required
                  value={formState.email}
                  onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="user-password">Password</label>
                <input
                  id="user-password"
                  type="password"
                  required
                  minLength={6}
                  value={formState.password}
                  onChange={(e) => setFormState((s) => ({ ...s, password: e.target.value }))}
                />
              </div>
            </>
          )}

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="user-role">Role</label>
              <select
                id="user-role"
                value={formState.role}
                onChange={(e) => setFormState((s) => ({ ...s, role: e.target.value }))}
              >
                <option value="developer">Developer</option>
                <option value="project_manager">Project Manager</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="user-active">Account Status</label>
              <select
                id="user-active"
                value={formState.is_active ? "true" : "false"}
                onChange={(e) => setFormState((s) => ({ ...s, is_active: e.target.value === "true" }))}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : editingUser ? "Save Changes" : "Create User"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
