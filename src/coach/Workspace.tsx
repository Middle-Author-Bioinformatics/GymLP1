import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  configured,
  signedIn,
  login,
  finishLogin,
  logout,
  request,
} from "./auth";
import "./workspace.css";

type Lesson = {
  id: string;
  week: number;
  title: string;
  video: string;
  minutes: number;
  notes: string;
};
type Course = {
  id: string;
  title: string;
  description: string;
  weeks: number;
  lessons: Lesson[];
  owner: string;
};
type Pair = { id: string; other: string; name: string };
type Me = { id: string; name: string; role: "coach" | "client"; pairs: Pair[] };
type Workout = {
  id: string;
  title: string;
  minutes: number;
  effort: number;
  rounds?: number;
  notes: string;
  courseId: string;
  lessonId: string;
  at: string;
  author: string;
};
type Message = { id: string; author: string; text: string; at: string };
type Plan = {
  id: string;
  title: string;
  date: string;
  time: string;
  zone: string;
  status: string;
  minutes: number;
  notes: string;
  video: string;
};
type Clip = {
  id: string;
  title: string;
  status: string;
  at: string;
  author: string;
  review?: string;
};
type Tab = "Courses" | "Training log" | "Coaching" | "Account";
const channel = "https://www.youtube.com/@sleepinglionmartial/videos";
const dateText = (v: string) =>
  new Date(v).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed";
const formData = (e: FormEvent<HTMLFormElement>) =>
  new FormData(e.currentTarget);
const str = (f: FormData, k: string) => String(f.get(k) ?? "");
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="wl-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Video({ id }: { id: string }) {
  return id ? (
    <div className="wl-video">
      <iframe
        title="YouTube lesson"
        src={"https://www.youtube-nocookie.com/embed/" + id}
        allow="encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
      <a
        href={"https://www.youtube.com/watch?v=" + id}
        target="_blank"
        rel="noreferrer"
      >
        Watch on YouTube ↗
      </a>
    </div>
  ) : null;
}
function Panel({ children }: { children: ReactNode }) {
  return <section className="wl-panel">{children}</section>;
}
function Empty({ children }: { children: ReactNode }) {
  return <div className="wl-empty">{children}</div>;
}

export default function Workspace() {
  const [me, setMe] = useState<Me | null>(null),
    [tab, setTab] = useState<Tab>("Courses"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]),
    [enrolled, setEnrolled] = useState<string[]>([]),
    [logs, setLogs] = useState<Workout[]>([]),
    [selected, setSelected] = useState(""),
    [lesson, setLesson] = useState<Lesson | null>(null),
    [invite, setInvite] = useState("");
  const [pair, setPair] = useState(""),
    [section, setSection] = useState("Messages"),
    [messages, setMessages] = useState<Message[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [clips, setClips] = useState<Clip[]>([]),
    [shared, setShared] = useState<Workout[]>([]),
    [play, setPlay] = useState<Record<string, string>>({});
  const [lessonRows, setLessonRows] = useState(1);
  async function refresh() {
    const [m, c, e, w] = await Promise.all([
      request<Me>("/me"),
      request<Course[]>("/courses"),
      request<{ courseId: string }[]>("/enrollments"),
      request<Workout[]>("/workouts"),
    ]);
    setMe(m);
    setCourses(c);
    setEnrolled(e.map((x) => x.courseId));
    setLogs(w);
  }
  async function action(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
      if (!signedIn()) setMe(null);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!configured) {
      setReady(true);
      return;
    }
    (async () => {
      try {
        await finishLogin();
        if (signedIn()) await refresh();
      } catch (e) {
        setError(errorText(e));
      } finally {
        setReady(true);
      }
    })();
  }, []);
  useEffect(() => {
    if (!pair || tab !== "Coaching") return;
    let alive = true;
    const prefix = "/pairs/" + pair;
    setMessages([]);
    setPlans([]);
    setClips([]);
    setShared([]);
    setPlay({});
    async function load() {
      try {
        const [m, p, v, w] = await Promise.all([
          request<Message[]>(prefix + "/messages"),
          request<Plan[]>(prefix + "/plans"),
          request<Clip[]>(prefix + "/videos"),
          request<Workout[]>(prefix + "/workouts"),
        ]);
        if (alive) {
          setMessages(m);
          setPlans(p);
          setClips(v);
          setShared(w);
        }
      } catch (e) {
        if (alive) {
          setError(errorText(e));
          if (!signedIn()) setMe(null);
        }
      }
    }
    void load();
    const interval = window.setInterval(load, 5000);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
  }, [pair, tab]);
  const current = courses.find((c) => c.id === selected);
  const done = new Set(
    logs.filter((l) => l.courseId === selected).map((l) => l.lessonId),
  );
  const prefix = "/pairs/" + pair;
  if (!ready)
    return (
      <div className="wl-login">
        <p>Connecting to Iron Lion…</p>
      </div>
    );
  if (!me)
    return (
      <div className="wl-login">
        <div className="wl-brand">
          <img src="/iron-lion-mark.png" alt="" />
          <b>IRON LION</b>
        </div>
        <div className="wl-login-card">
          <p className="wl-eyebrow">MARTIAL ARTS · PERSONAL TRAINING</p>
          <h1>Train with purpose.</h1>
          <p>
            Courses, personalized lesson plans, practice logs and a direct line
            to your coach.
          </p>
          {error && (
            <p role="alert" className="wl-error">
              {error}
            </p>
          )}
          {configured ? (
            <button
              className="wl-primary"
              onClick={() => void login().catch((e) => setError(errorText(e)))}
            >
              Sign in to your account
            </button>
          ) : (
            <p className="wl-muted">
              The coaching workspace has not been connected to its AWS backend
              yet.
            </p>
          )}
          <a href="?demo=1" className="wl-muted">
            Explore the original sample app
          </a>
        </div>
      </div>
    );
  const addLog = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = formData(e),
      form = e.currentTarget;
    await action(async () => {
      await request("/workouts", {
        title: str(f, "title"),
        minutes: Number(f.get("minutes")),
        effort: Number(f.get("effort")),
        rounds: Number(f.get("rounds")),
        notes: str(f, "notes"),
        courseId: lesson && current ? current.id : "",
        lessonId: lesson?.id ?? "",
        pairId: str(f, "pair"),
      });
      await refresh();
      setLesson(null);
      form.reset();
      setTab("Training log");
    });
  };
  const logForm = (
    <form onSubmit={addLog} className="wl-form">
      <Field label="Session">
        <input
          name="title"
          required
          maxLength={100}
          defaultValue={lesson?.title ?? ""}
        />
      </Field>
      <div className="wl-two">
        <Field label="Minutes">
          <input
            name="minutes"
            type="number"
            min="1"
            max="600"
            required
            defaultValue={lesson?.minutes ?? 30}
          />
        </Field>
        <Field label="Effort (1–10)">
          <input
            name="effort"
            type="number"
            min="1"
            max="10"
            required
            defaultValue={5}
          />
        </Field>
      </div>
      <Field label="Rounds / sets (optional)">
        <input name="rounds" type="number" min="0" max="100" placeholder="0" />
      </Field>
      <Field label="Practice notes">
        <textarea
          name="notes"
          maxLength={1500}
          placeholder="What went well? What needs work?"
        />
      </Field>
      <Field label="Share with">
        <select name="pair">
          <option value="">Keep private</option>
          {me.pairs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <button className="wl-primary" disabled={busy}>
        Save workout
      </button>
    </form>
  );
  return (
    <div className="wl-shell">
      <aside className="wl-sidebar">
        <div className="wl-brand">
          <img src="/iron-lion-mark.png" alt="" />
          <b>IRON LION</b>
        </div>
        <div className="wl-nav">
          {(["Courses", "Training log", "Coaching", "Account"] as Tab[]).map(
            (t) => (
              <button
                key={t}
                className={tab === t ? "active" : ""}
                onClick={() => {
                  setTab(t);
                  setError("");
                  setLesson(null);
                }}
              >
                {t}
              </button>
            ),
          )}
        </div>
        <div className="wl-side-bottom">
          <span>{me.name || "Your account"}</span>
          <small>
            {me.role === "coach" ? "Coach workspace" : "Student workspace"}
          </small>
          <button onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="wl-main">
        <header className="wl-header">
          <div>
            <p className="wl-eyebrow">IRON LION TRAINING</p>
            <h1>{tab}</h1>
          </div>
          <span className="wl-tag">
            {me.role === "coach" ? "Coach" : "Student"}
          </span>
        </header>
        {error && (
          <p role="alert" className="wl-error">
            {error} <button onClick={() => setError("")}>Dismiss</button>
          </p>
        )}
        {!me.name && tab !== "Account" && (
          <button className="wl-notice" onClick={() => setTab("Account")}>
            Set your display name before connecting with a coach or student.
          </button>
        )}
        {tab === "Courses" && (
          <>
            <div className="wl-stats">
              <Panel>
                <small>Enrolled courses</small>
                <strong>{enrolled.length}</strong>
              </Panel>
              <Panel>
                <small>Sessions logged</small>
                <strong>{logs.length}</strong>
              </Panel>
              <Panel>
                <small>Training minutes</small>
                <strong>{logs.reduce((n, l) => n + l.minutes, 0)}</strong>
              </Panel>
            </div>
            {!current ? (
              <>
                <h2>Course library</h2>
                <div className="wl-grid">
                  {courses.map((c) => (
                    <article className="wl-course" key={c.id}>
                      <div className="wl-cover">
                        {c.lessons[0]?.video ? (
                          <img
                            src={
                              "https://i.ytimg.com/vi/" +
                              c.lessons[0].video +
                              "/hqdefault.jpg"
                            }
                            alt=""
                          />
                        ) : (
                          <div className="wl-cover-fallback">IRON LION</div>
                        )}
                        <span>{c.weeks} weeks</span>
                      </div>
                      <div className="wl-course-body">
                        <p className="wl-eyebrow">
                          {c.owner === "system"
                            ? "SLEEPING LION REFERENCES"
                            : "COACH COURSE"}
                        </p>
                        <h2>{c.title}</h2>
                        <p>{c.description}</p>
                        <div className="wl-course-foot">
                          <span>
                            {c.lessons.length} lessons ·{" "}
                            {enrolled.includes(c.id)
                              ? "Enrolled"
                              : "Free enrollment"}
                          </span>
                          <button
                            className="wl-primary"
                            onClick={() => {
                              setSelected(c.id);
                              setLesson(null);
                            }}
                          >
                            View course
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                {me.role === "coach" && (
                  <Panel>
                    <h2>Create a course</h2>
                    <form
                      className="wl-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = formData(e);
                        void action(async () => {
                          await request("/courses", {
                            title: str(f, "title"),
                            description: str(f, "description"),
                            lessons: Array.from(
                              { length: lessonRows },
                              (_, i) => ({
                                title: str(f, "lt" + i),
                                week: Number(f.get("w" + i)),
                                minutes: Number(f.get("m" + i)),
                                video: str(f, "v" + i),
                                notes: str(f, "n" + i),
                              }),
                            ),
                          });
                          await refresh();
                          setLessonRows(1);
                        });
                      }}
                    >
                      <Field label="Course name">
                        <input name="title" required maxLength={100} />
                      </Field>
                      <Field label="Description">
                        <textarea
                          name="description"
                          required
                          maxLength={1000}
                        />
                      </Field>
                      {Array.from({ length: lessonRows }, (_, i) => (
                        <div className="wl-lesson-builder" key={i}>
                          <Field label={"Lesson " + (i + 1)}>
                            <input name={"lt" + i} required maxLength={100} />
                          </Field>
                          <div className="wl-two">
                            <Field label="Week">
                              <input
                                name={"w" + i}
                                type="number"
                                defaultValue={i + 1}
                                min="1"
                                max="52"
                                required
                              />
                            </Field>
                            <Field label="Minutes">
                              <input
                                name={"m" + i}
                                type="number"
                                defaultValue={30}
                                min="1"
                                max="180"
                                required
                              />
                            </Field>
                          </div>
                          <Field label="YouTube video URL (optional)">
                            <input name={"v" + i} />
                          </Field>
                          <Field label="Lesson instructions">
                            <textarea name={"n" + i} maxLength={1500} />
                          </Field>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="wl-secondary"
                        disabled={lessonRows >= 24}
                        onClick={() => setLessonRows((n) => n + 1)}
                      >
                        + Add lesson
                      </button>
                      <button className="wl-primary" disabled={busy}>
                        Publish course
                      </button>
                    </form>
                  </Panel>
                )}
              </>
            ) : (
              <>
                <button
                  className="wl-secondary"
                  onClick={() => {
                    setSelected("");
                    setLesson(null);
                  }}
                >
                  ← Course library
                </button>
                <Panel>
                  <p className="wl-eyebrow">
                    {current.weeks} WEEKS · {current.lessons.length} LESSONS
                  </p>
                  <h2>{current.title}</h2>
                  <p>{current.description}</p>
                  {current.owner === "system" && (
                    <a href={channel} target="_blank" rel="noreferrer">
                      Original Sleeping Lion Martial Arts channel ↗
                    </a>
                  )}
                  {enrolled.includes(current.id) ? (
                    <div className="wl-progress">
                      <progress
                        value={done.size}
                        max={current.lessons.length}
                      />
                      <span>
                        {done.size} / {current.lessons.length} lessons logged
                      </span>
                      <button
                        className="wl-secondary"
                        disabled={busy}
                        onClick={() =>
                          void action(async () => {
                            await request("/unenroll", {
                              courseId: current.id,
                            });
                            await refresh();
                          })
                        }
                      >
                        Unenroll
                      </button>
                    </div>
                  ) : (
                    <button
                      className="wl-primary"
                      disabled={busy}
                      onClick={() =>
                        void action(async () => {
                          await request("/enrollments", {
                            courseId: current.id,
                          });
                          await refresh();
                        })
                      }
                    >
                      Enroll for free
                    </button>
                  )}
                </Panel>
                {current.lessons.map((l) => (
                  <Panel key={l.id}>
                    <button
                      className="wl-lesson"
                      onClick={() => setLesson(lesson?.id === l.id ? null : l)}
                    >
                      <span>Week {l.week}</span>
                      <strong>{l.title}</strong>
                      <small>
                        {done.has(l.id) ? "Completed" : l.minutes + " min"}
                      </small>
                    </button>
                    {lesson?.id === l.id && (
                      <div className="wl-stack">
                        <p>{l.notes}</p>
                        <Video id={l.video} />
                        <p className="wl-muted">
                          Practice only coach-approved movements. Partner
                          techniques require qualified supervision.
                        </p>
                        {enrolled.includes(current.id) ? (
                          logForm
                        ) : (
                          <p>Enroll to track this lesson.</p>
                        )}
                      </div>
                    )}
                  </Panel>
                ))}
              </>
            )}
          </>
        )}
        {tab === "Training log" && (
          <>
            <div className="wl-split">
              <Panel>
                <h2>Log a practice session</h2>
                {logForm}
              </Panel>
              <Panel>
                <h2>Session history</h2>
                {!logs.length ? (
                  <Empty>No workouts logged yet.</Empty>
                ) : (
                  logs
                    .slice()
                    .reverse()
                    .map((l) => (
                      <article className="wl-list-item" key={l.id}>
                        <strong>{l.title}</strong>
                        <small>
                          {dateText(l.at)} · {l.minutes} min · Effort {l.effort}
                          /10{l.rounds ? " · " + l.rounds + " rounds/sets" : ""}
                        </small>
                        <p>{l.notes}</p>
                      </article>
                    ))
                )}
              </Panel>
            </div>
          </>
        )}
        {tab === "Coaching" && (
          <>
            <div className="wl-split">
              <Panel>
                <h2>
                  {me.role === "coach" ? "Your students" : "Your coaches"}
                </h2>
                {!me.pairs.length && <Empty>No connections yet.</Empty>}
                {me.pairs.map((p) => (
                  <button
                    key={p.id}
                    className={"wl-contact " + (pair === p.id ? "active" : "")}
                    onClick={() => setPair(p.id)}
                  >
                    {p.name}
                    <span>›</span>
                  </button>
                ))}
              </Panel>
              <Panel>
                <h2>
                  {me.role === "coach"
                    ? "Invite a student"
                    : "Connect to a coach"}
                </h2>
                {me.role === "coach" ? (
                  <>
                    <button
                      className="wl-primary"
                      disabled={busy || !me.name}
                      onClick={() =>
                        void action(async () =>
                          setInvite(
                            (await request<{ code: string }>("/invites", {}))
                              .code,
                          ),
                        )
                      }
                    >
                      Generate invitation
                    </button>
                    {invite && (
                      <p className="wl-code">
                        {invite}
                        <br />
                        <small>
                          Share this one-use code privately. Expires in 24
                          hours.
                        </small>
                      </p>
                    )}
                  </>
                ) : (
                  <form
                    className="wl-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = formData(e);
                      void action(async () => {
                        const p = await request<{ id: string }>("/connect", {
                          code: str(f, "code"),
                        });
                        await refresh();
                        setPair(p.id);
                      });
                    }}
                  >
                    <Field label="Invitation code">
                      <input name="code" required />
                    </Field>
                    <button className="wl-primary" disabled={busy || !me.name}>
                      Connect
                    </button>
                  </form>
                )}
              </Panel>
            </div>
            {pair && (
              <Panel>
                <div className="wl-subnav">
                  {[
                    "Messages",
                    "Lesson plans",
                    "Shared workouts",
                    "Videos",
                  ].map((t) => (
                    <button
                      key={t}
                      className={section === t ? "active" : ""}
                      onClick={() => setSection(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {section === "Messages" && (
                  <>
                    <div className="wl-thread">
                      {!messages.length && (
                        <Empty>Start your conversation.</Empty>
                      )}
                      {messages.map((m) => (
                        <div
                          key={m.id}
                          className={
                            "wl-bubble " + (m.author === me.id ? "mine" : "")
                          }
                        >
                          <small>
                            {m.author === me.id
                              ? "You"
                              : me.pairs.find((p) => p.id === pair)?.name}{" "}
                            · {dateText(m.at)}
                          </small>
                          <p>{m.text}</p>
                        </div>
                      ))}
                    </div>
                    <form
                      className="wl-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = formData(e),
                          form = e.currentTarget;
                        void action(async () => {
                          const m = await request<Message>(
                            prefix + "/messages",
                            { text: str(f, "text") },
                          );
                          setMessages((prev) =>
                            prev.some((x) => x.id === m.id)
                              ? prev
                              : [...prev, m],
                          );
                          form.reset();
                        });
                      }}
                    >
                      <Field label="Message">
                        <textarea
                          name="text"
                          required
                          maxLength={4000}
                          placeholder="Write to your training partner"
                        />
                      </Field>
                      <button className="wl-primary" disabled={busy}>
                        Send message
                      </button>
                    </form>
                  </>
                )}
                {section === "Lesson plans" && (
                  <>
                    {!plans.length && <Empty>No lessons scheduled.</Empty>}
                    {plans.map((p) => (
                      <article key={p.id} className="wl-list-item">
                        <strong>{p.title}</strong>
                        <small>
                          {p.date} {p.time} {p.zone} · {p.minutes} min ·{" "}
                          {p.status}
                        </small>
                        <p>{p.notes}</p>
                        <Video id={p.video} />
                        {p.status !== "cancelled" && (
                          <div className="wl-two">
                            {(me.role === "coach"
                              ? ["cancelled"]
                              : ["confirmed", "declined"]
                            ).map((status) => (
                              <button
                                className="wl-secondary"
                                key={status}
                                disabled={busy || p.status === status}
                                onClick={() =>
                                  void action(async () => {
                                    await request(prefix + "/plan-status", {
                                      id: p.id,
                                      date: p.date,
                                      status,
                                    });
                                    setPlans(
                                      await request<Plan[]>(prefix + "/plans"),
                                    );
                                  })
                                }
                              >
                                {status === "cancelled"
                                  ? "Cancel lesson"
                                  : status === "confirmed"
                                    ? "Confirm lesson"
                                    : "Decline lesson"}
                              </button>
                            ))}
                          </div>
                        )}
                      </article>
                    ))}
                    {me.role === "coach" && (
                      <form
                        className="wl-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = formData(e),
                            form = e.currentTarget;
                          void action(async () => {
                            await request(prefix + "/plans", {
                              title: str(f, "title"),
                              date: str(f, "date"),
                              time: str(f, "time"),
                              zone: str(f, "zone"),
                              minutes: Number(f.get("minutes")),
                              notes: str(f, "notes"),
                              video: str(f, "video"),
                            });
                            setPlans(await request<Plan[]>(prefix + "/plans"));
                            form.reset();
                          });
                        }}
                      >
                        <h2>Schedule a lesson</h2>
                        <Field label="Title">
                          <input name="title" required maxLength={100} />
                        </Field>
                        <div className="wl-two">
                          <Field label="Date">
                            <input name="date" type="date" required />
                          </Field>
                          <Field label="Minutes">
                            <input
                              name="minutes"
                              type="number"
                              min="1"
                              max="180"
                              defaultValue={30}
                              required
                            />
                          </Field>
                        </div>
                        <div className="wl-two">
                          <Field label="Time (optional)">
                            <input name="time" type="time" />
                          </Field>
                          <Field label="Time zone">
                            <input
                              name="zone"
                              defaultValue={
                                Intl.DateTimeFormat().resolvedOptions().timeZone
                              }
                            />
                          </Field>
                        </div>
                        <Field label="Video URL (optional)">
                          <input name="video" />
                        </Field>
                        <Field label="Plan and instructions">
                          <textarea name="notes" maxLength={1500} />
                        </Field>
                        <button className="wl-primary" disabled={busy}>
                          Schedule lesson
                        </button>
                      </form>
                    )}
                  </>
                )}
                {section === "Shared workouts" && (
                  <>
                    {!shared.length && <Empty>No shared workouts.</Empty>}
                    {shared.map((w) => (
                      <article className="wl-list-item" key={w.id}>
                        <strong>{w.title}</strong>
                        <small>
                          {dateText(w.at)} · {w.minutes} min · Effort {w.effort}
                          /10{w.rounds ? " · " + w.rounds + " rounds/sets" : ""}
                        </small>
                        <p>{w.notes}</p>
                      </article>
                    ))}
                  </>
                )}
                {section === "Videos" && (
                  <>
                    <form
                      className="wl-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = formData(e),
                          form = e.currentTarget;
                        void action(async () => {
                          const file = f.get("file");
                          if (!(file instanceof File) || !file.size)
                            throw new Error("Select a video");
                          const upload = await request<{
                            id: string;
                            url: string;
                            fields: Record<string, string>;
                          }>(prefix + "/upload", {
                            title: str(f, "title"),
                            mime: file.type,
                            size: file.size,
                          });
                          const body = new FormData();
                          Object.entries(upload.fields).forEach(([k, v]) =>
                            body.append(k, v),
                          );
                          body.append("file", file);
                          const result = await fetch(upload.url, {
                            method: "POST",
                            body,
                          });
                          if (!result.ok) throw new Error("Upload failed");
                          await request(prefix + "/confirm", { id: upload.id });
                          setClips(await request<Clip[]>(prefix + "/videos"));
                          form.reset();
                        });
                      }}
                    >
                      <h2>Share a practice clip</h2>
                      <Field label="Clip title">
                        <input name="title" required maxLength={100} />
                      </Field>
                      <Field label="Video (MP4, WebM, MOV; up to 100 MB)">
                        <input
                          name="file"
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          required
                        />
                      </Field>
                      <p className="wl-muted">
                        Only you and your connected training partner can access
                        the clip. Files expire after 180 days.
                      </p>
                      <button className="wl-primary" disabled={busy}>
                        Upload clip
                      </button>
                    </form>
                    {clips.map((c) => (
                      <article className="wl-list-item" key={c.id}>
                        <strong>{c.title}</strong>
                        <small>
                          {dateText(c.at)} · {c.status}
                        </small>
                        {play[c.id] ? (
                          <video
                            controls
                            src={play[c.id]}
                            className="wl-player"
                          />
                        ) : (
                          <button
                            className="wl-secondary"
                            disabled={busy}
                            onClick={() =>
                              void action(async () => {
                                const p = await request<{ url: string }>(
                                  prefix + "/play",
                                  { id: c.id },
                                );
                                setPlay((old) => ({ ...old, [c.id]: p.url }));
                              })
                            }
                          >
                            Play clip
                          </button>
                        )}
                        {c.review && <p>Coach feedback: {c.review}</p>}
                        {me.role === "coach" && c.author !== me.id && (
                          <form
                            className="wl-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = formData(e);
                              void action(async () => {
                                await request(prefix + "/review", {
                                  id: c.id,
                                  review: str(f, "review"),
                                });
                                setClips(
                                  await request<Clip[]>(prefix + "/videos"),
                                );
                              });
                            }}
                          >
                            <Field label="Coach feedback">
                              <textarea
                                name="review"
                                required
                                maxLength={1500}
                                defaultValue={c.review}
                              />
                            </Field>
                            <button className="wl-primary" disabled={busy}>
                              Save feedback
                            </button>
                          </form>
                        )}
                      </article>
                    ))}
                  </>
                )}
              </Panel>
            )}
          </>
        )}
        {tab === "Account" && (
          <Panel>
            <h2>Profile</h2>
            <form
              className="wl-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = formData(e);
                void action(async () => {
                  await request("/me", { name: str(f, "name") });
                  await refresh();
                });
              }}
            >
              <Field label="Display name">
                <input
                  name="name"
                  defaultValue={me.name}
                  required
                  maxLength={80}
                />
              </Field>
              <p>Account type: {me.role}</p>
              <button className="wl-primary" disabled={busy}>
                Save profile
              </button>
            </form>
          </Panel>
        )}
      </main>
    </div>
  );
}
