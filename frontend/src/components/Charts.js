"use client";

const CHART_COLORS = ["#64748b", "#0284c7", "#d97706", "#16a34a", "#dc2626"];

export function DonutChart({ title, data }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="card">
      <h2 className="card-title">{title}</h2>
      {total === 0 ? (
        <div className="empty-state">No task data available yet.</div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: "1.5rem", flexWrap: "wrap" }}>
          <svg width="144" height="144" viewBox="0 0 144 144" role="img" aria-label={title}>
            <circle cx="72" cy="72" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="18" />
            {data.map((item, idx) => {
              if (item.count === 0) return null;
              const segmentLength = (item.count / total) * circumference;
              const dashArray = `${segmentLength} ${circumference - segmentLength}`;
              const dashOffset = -offset;
              offset += segmentLength;
              return (
                <circle
                  key={item.label}
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                  strokeWidth="18"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 72 72)"
                />
              );
            })}
            <text x="72" y="69" textAnchor="middle" fontSize="20" fontWeight="700" fill="#0f172a">
              {total}
            </text>
            <text x="72" y="88" textAnchor="middle" fontSize="11" fill="#64748b">
              Total Tasks
            </text>
          </svg>

          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.5rem", flex: 1 }}>
            {data.map((item, idx) => (
              <li
                key={item.label}
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.9rem" }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      background: CHART_COLORS[idx % CHART_COLORS.length],
                      display: "inline-block",
                    }}
                  />
                  {item.label}
                </span>
                <strong>{item.count}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function BarChart({ title, data }) {
  const maxCount = Math.max(1, ...data.map((item) => item.count));

  return (
    <div className="card">
      <h2 className="card-title">{title}</h2>
      {data.every((item) => item.count === 0) ? (
        <div className="empty-state">No task data available yet.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          {data.map((item, idx) => {
            const widthPct = Math.round((item.count / maxCount) * 100);
            return (
              <div key={item.label}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.86rem", marginBottom: "0.25rem" }}>
                  <span>{item.label}</span>
                  <strong>{item.count}</strong>
                </div>
                <div style={{ height: 10, background: "#e2e8f0", borderRadius: 999, overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${widthPct}%`,
                      height: "100%",
                      background: CHART_COLORS[idx % CHART_COLORS.length],
                      borderRadius: 999,
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
