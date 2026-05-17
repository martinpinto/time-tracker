import { StrictMode } from "react";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { CalendarDays, Clock3, History, Play, Square } from "lucide-react";
import "./styles.css";

const STORAGE_KEY = "simple-time-tracker-v1";

function toDateKey(date) {
  return date.toLocaleDateString("en-CA");
}

function formatDay(date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function formatTime(date) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function formatDuration(ms) {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  }

  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return { sessions: [], activeStartedAt: null };
    }

    const parsed = JSON.parse(saved);
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      activeStartedAt:
        typeof parsed.activeStartedAt === "string" ? parsed.activeStartedAt : null
    };
  } catch {
    return { sessions: [], activeStartedAt: null };
  }
}

function groupSessionsByDay(sessions) {
  return sessions.reduce((days, session) => {
    const started = new Date(session.start);
    const key = toDateKey(started);
    const existing = days.get(key) ?? {
      key,
      label: formatDay(started),
      sessions: [],
      totalMs: 0
    };

    const totalMs = new Date(session.end).getTime() - started.getTime();
    existing.sessions.push(session);
    existing.totalMs += totalMs;
    days.set(key, existing);
    return days;
  }, new Map());
}

function App() {
  const [{ sessions, activeStartedAt }, setTracker] = React.useState(loadState);
  const [now, setNow] = React.useState(() => new Date());

  React.useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ sessions, activeStartedAt })
    );
  }, [sessions, activeStartedAt]);

  React.useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  const activeStartDate = activeStartedAt ? new Date(activeStartedAt) : null;
  const activeMs = activeStartDate ? now.getTime() - activeStartDate.getTime() : 0;
  const completedMs = sessions.reduce(
    (total, session) =>
      total + new Date(session.end).getTime() - new Date(session.start).getTime(),
    0
  );
  const todayKey = toDateKey(now);
  const todayMs =
    sessions.reduce((total, session) => {
      if (toDateKey(new Date(session.start)) !== todayKey) {
        return total;
      }

      return (
        total + new Date(session.end).getTime() - new Date(session.start).getTime()
      );
    }, 0) + (activeStartDate && toDateKey(activeStartDate) === todayKey ? activeMs : 0);

  const days = Array.from(groupSessionsByDay(sessions).values()).sort((a, b) =>
    b.key.localeCompare(a.key)
  );

  const activeDayExists =
    activeStartDate && !days.some((day) => day.key === toDateKey(activeStartDate));

  if (activeDayExists) {
    days.unshift({
      key: toDateKey(activeStartDate),
      label: formatDay(activeStartDate),
      sessions: [],
      totalMs: activeMs,
      active: true
    });
  } else if (activeStartDate) {
    const day = days.find((item) => item.key === toDateKey(activeStartDate));
    if (day) {
      day.totalMs += activeMs;
      day.active = true;
    }
  }

  function toggleTracking() {
    if (activeStartedAt) {
      setTracker((current) => ({
        activeStartedAt: null,
        sessions: [
          ...current.sessions,
          {
            id: crypto.randomUUID(),
            start: current.activeStartedAt,
            end: new Date().toISOString()
          }
        ]
      }));
      return;
    }

    setTracker((current) => ({
      ...current,
      activeStartedAt: new Date().toISOString()
    }));
  }

  return (
    <main className="app-shell">
      <section className="tracker-panel" aria-label="Time tracker">
        <div className="date-strip">
          <CalendarDays size={22} aria-hidden="true" />
          <span>{formatDay(now)}</span>
        </div>

        <button
          className={`track-button ${activeStartedAt ? "is-active" : ""}`}
          type="button"
          onClick={toggleTracking}
          aria-pressed={Boolean(activeStartedAt)}
        >
          <span className="button-icon" aria-hidden="true">
            {activeStartedAt ? <Square size={54} /> : <Play size={58} />}
          </span>
          <span>{activeStartedAt ? "Stop" : "Start"}</span>
        </button>

        <div className="status-line" aria-live="polite">
          {activeStartedAt
            ? `Tracking since ${formatTime(activeStartDate)}`
            : "Ready when work starts"}
        </div>

        <div className="stats-grid">
          <article className="stat-card">
            <Clock3 size={22} aria-hidden="true" />
            <span>Today</span>
            <strong>{formatDuration(todayMs)}</strong>
          </article>
          <article className="stat-card">
            <History size={22} aria-hidden="true" />
            <span>Total</span>
            <strong>{formatDuration(completedMs + activeMs)}</strong>
          </article>
          <article className="stat-card">
            <CalendarDays size={22} aria-hidden="true" />
            <span>Worked days</span>
            <strong>{days.length}</strong>
          </article>
        </div>
      </section>

      <section className="history-panel" aria-label="Work history">
        <div className="history-heading">
          <h1>Work History</h1>
          <p>{sessions.length} saved session{sessions.length === 1 ? "" : "s"}</p>
        </div>

        {days.length === 0 ? (
          <div className="empty-state">
            <Clock3 size={34} aria-hidden="true" />
            <p>No work time recorded yet.</p>
          </div>
        ) : (
          <div className="day-list">
            {days.map((day) => (
              <article className="day-card" key={day.key}>
                <div className="day-summary">
                  <div>
                    <h2>{day.label}</h2>
                    <span>
                      {day.sessions.length} session
                      {day.sessions.length === 1 ? "" : "s"}
                      {day.active ? " plus active time" : ""}
                    </span>
                  </div>
                  <strong>{formatDuration(day.totalMs)}</strong>
                </div>

                {day.sessions.length > 0 && (
                  <ol className="session-list">
                    {day.sessions
                      .slice()
                      .reverse()
                      .map((session) => {
                        const start = new Date(session.start);
                        const end = new Date(session.end);
                        return (
                          <li key={session.id}>
                            <span>
                              {formatTime(start)} - {formatTime(end)}
                            </span>
                            <strong>
                              {formatDuration(end.getTime() - start.getTime())}
                            </strong>
                          </li>
                        );
                      })}
                  </ol>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default App;

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
