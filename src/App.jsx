import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import {
  Plus, Search, Moon, Sun, LayoutDashboard, LayoutGrid, List as ListIcon,
  Calendar as CalendarIcon, Bell, Filter, X, Trash2, Copy,
  CheckCircle2, Circle, Clock, AlertTriangle, User,
  Paperclip, Repeat, ChevronLeft, ChevronRight, GripVertical, Check,
  Download, Upload, Timer, ChevronDown,
  ArrowUp, ArrowDown, Link2, Palette, Image as ImageIcon,
  Layers, Pencil, Mail, Flag, CornerDownRight, CalendarRange, Target,
  CalendarDays, CalendarCheck, ExternalLink
} from "lucide-react";

/* ---------------------------------------------------------------------- */
/* Constants                                                                */
/* ---------------------------------------------------------------------- */

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
`;

const PRIORITIES = [
  { key: "low", label: "Low", color: "#38BDF8" },
  { key: "medium", label: "Medium", color: "#F5A524" },
  { key: "high", label: "High", color: "#FB7185" },
];
const PRIORITY_MAP = Object.fromEntries(PRIORITIES.map((p) => [p.key, p]));

const STATUSES = [
  { key: "todo", label: "To Do", color: "#9CA3AF" },
  { key: "waiting", label: "Waiting", color: "#A78BFA" },
  { key: "inprogress", label: "In Progress", color: "#5B5BD6" },
  { key: "done", label: "Done", color: "#2DD4BF" },
];
const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.key, s]));

const DEFAULT_CATEGORIES = [
  { name: "TSM", color: "#F5A524" },
  { name: "Partners", color: "#2DD4BF" },
  { name: "Marketing", color: "#5B5BD6" },
  { name: "Svetlana", color: "#F472B6" },
  { name: "Reporting", color: "#C026D3" },
  { name: "Issues", color: "#38BDF8" },
  { name: "Forecast", color: "#34D399" },
  { name: "AOP", color: "#A78BFA" },
  { name: "Orders", color: "#EF4444" },
  { name: "Accruals", color: "#FB923C" },
  { name: "Other", color: "#9CA3AF" },
];
const CATEGORY_NAMES = new Set(DEFAULT_CATEGORIES.map((c) => c.name));
function normalizeCategory(name) {
  if (!name) return "";
  return CATEGORY_NAMES.has(name) ? name : "Other";
}

const PARTNERS = ["ALTA", "Naturlend", "Omega", "ABC", "Elit", "Other"];
const EMPTY_FILTERS = { statuses: [], priorities: [], categories: [], partners: [], tag: "", title: "", due: "" };

const RECUR_OPTIONS = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
];

const ACCENT_OPTIONS = ["#5B5BD6", "#2DD4BF", "#FB7185", "#F5A524", "#38BDF8", "#A78BFA"];

const HOURS = Array.from({ length: 24 }, (_, i) => i);

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function pad(n) { return String(n).padStart(2, "0"); }
function toLocalInputValue(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}
function fmtDate(d) {
  if (!d) return "—";
  const dt = new Date(d);
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
function fmtDay(d) {
  const dt = new Date(d);
  return dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
function fmtDateTime(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function isOverdue(task) {
  if (!task.dueDate || task.status === "done") return false;
  return new Date(task.dueDate).getTime() < Date.now();
}
function dueSoon(task) {
  if (!task.dueDate || task.status === "done") return false;
  const diff = new Date(task.dueDate).getTime() - Date.now();
  return diff > 0 && diff < 1000 * 60 * 60 * 24;
}
function dateKey(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}
function startOfWeek(d) {
  const dt = new Date(d);
  const day = dt.getDay();
  dt.setDate(dt.getDate() - day);
  dt.setHours(0, 0, 0, 0);
  return dt;
}
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function normalizeTask(t) {
  const n = {
    emailLink: "", partner: "", endTime: null, projectId: null, parentTaskId: null,
    notesImages: [], attachments: [], tags: [], subtasks: [],
    order: t.createdAt ? Date.parse(t.createdAt) : Date.now(),
    ...t,
    category: normalizeCategory(t.category),
  };
  if (n.plannedDue === undefined) n.plannedDue = n.dueDate || null;
  return n;
}
function isDescendantOf(tasks, ancestorId, taskId) {
  let current = tasks.find((t) => t.id === taskId);
  while (current && current.parentTaskId) {
    if (current.parentTaskId === ancestorId) return true;
    current = tasks.find((t) => t.id === current.parentTaskId);
  }
  return false;
}
function getDescendants(tasks, id) {
  const direct = tasks.filter((t) => t.parentTaskId === id);
  return direct.reduce((acc, t) => [...acc, t, ...getDescendants(tasks, t.id)], []);
}

/* ---- ISO weeks (Monday-first) ---- */
function addDays(d, n) { const dt = new Date(d); dt.setDate(dt.getDate() + n); return dt; }
function startOfIsoWeek(d) {
  const dt = new Date(d);
  dt.setHours(0, 0, 0, 0);
  dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
  return dt;
}
function isoWeekInfo(d) {
  const dt = new Date(d);
  dt.setHours(0, 0, 0, 0);
  dt.setDate(dt.getDate() + 3 - ((dt.getDay() + 6) % 7));
  const week1 = new Date(dt.getFullYear(), 0, 4);
  const week = 1 + Math.round(((dt - week1) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
  return { week, year: dt.getFullYear() };
}
function isoWeeksInYear(y) { return isoWeekInfo(new Date(y, 11, 28)).week; }
function mondayOfIsoWeek(year, week) { return addDays(startOfIsoWeek(new Date(year, 0, 4)), (week - 1) * 7); }
function weeksOfMonth(y, m) {
  const out = [];
  let d = addDays(startOfIsoWeek(new Date(y, m, 1)), -7);
  for (let i = 0; i < 8; i++) {
    const th = addDays(d, 3);
    if (th.getFullYear() === y && th.getMonth() === m) out.push(d);
    d = addDays(d, 7);
  }
  return out;
}

/* ---- Efficiency: done by its due date and not moved to another week ---- */
function isOnTime(t) {
  if (t.status !== "done" || !t.plannedDue) return false;
  const planned = new Date(t.plannedDue);
  const due = new Date(t.dueDate || t.plannedDue);
  if (startOfIsoWeek(due).getTime() !== startOfIsoWeek(planned).getTime()) return false;
  if (!t.completedAt) return true;
  const dueEnd = new Date(due);
  dueEnd.setHours(23, 59, 59, 999);
  return new Date(t.completedAt).getTime() <= dueEnd.getTime();
}
function weekStats(tasks, monday, now) {
  const start = monday.getTime(), end = addDays(monday, 7).getTime();
  let planned = 0, ok = 0;
  tasks.forEach((t) => {
    if (!t.plannedDue) return;
    const p = new Date(t.plannedDue).getTime();
    if (p < start || p >= end) return;
    planned++;
    if (isOnTime(t)) ok++;
  });
  const future = start > now.getTime();
  return { planned, ok, future, pct: planned > 0 && !future ? Math.round((ok / planned) * 100) : null };
}

/* ---- "Done" marker (highlighter) ---- */
function doneBg(tk) { return `rgba(34, 197, 94, ${tk.isDark ? 0.38 : 0.42})`; }
function doneMark(tk) {
  return {
    background: `linear-gradient(transparent 15%, ${doneBg(tk)} 15%, ${doneBg(tk)} 92%, transparent 92%)`,
    borderRadius: 3, padding: "0 4px", WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone",
  };
}

/* ---- list column filter: due presets ---- */
const DUE_OPTIONS = [
  { key: "overdue", label: "Overdue" }, { key: "today", label: "Today" },
  { key: "week", label: "This week" }, { key: "next7", label: "Next 7 days" }, { key: "nodate", label: "No date" },
];
function matchesDue(t, key, now) {
  if (key === "nodate") return !t.dueDate;
  if (!t.dueDate) return false;
  const due = new Date(t.dueDate);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (key === "overdue") return isOverdue(t);
  if (key === "today") return dateKey(due) === dateKey(now);
  if (key === "week") return startOfIsoWeek(due).getTime() === startOfIsoWeek(now).getTime();
  if (key === "next7") return due >= today && due < addDays(today, 7);
  return true;
}

/* ---------------------------------------------------------------------- */
/* Seed data                                                               */
/* ---------------------------------------------------------------------- */

function seedTasks() {
  const now = Date.now();
  const day = 86400000;
  const t1 = uid(), t2 = uid();
  return [
    {
      id: t1, title: "Redesign onboarding flow", description: "Simplify the 5-step signup into 2 steps.",
      priority: "high", status: "inprogress", dueDate: new Date(now + day * 1).toISOString(),
      category: "TSM", tags: ["design", "ux"], assignee: "Nino", recurring: null, dependsOn: null,
      subtasks: [{ id: uid(), title: "Wireframes", done: true }, { id: uid(), title: "Review with team", done: false }],
      notes: "", notesImages: [], attachments: [], timeSpent: 25, createdAt: new Date(now - day * 3).toISOString(), completedAt: null,
    },
    {
      id: t2, title: "Quarterly supplier report", description: "Compile Q2 numbers for ABC & Alta.",
      priority: "high", status: "todo", dueDate: new Date(now - day * 1).toISOString(),
      category: "TSM", tags: ["report"], assignee: "", recurring: null, dependsOn: null,
      subtasks: [], notes: "", notesImages: [], attachments: [], timeSpent: 0, createdAt: new Date(now - day * 5).toISOString(), completedAt: null,
    },
    {
      id: uid(), title: "Morning run", description: "5k easy pace.",
      priority: "low", status: "todo", dueDate: new Date(now + day * 0.3).toISOString(),
      category: "Other", tags: ["health"], assignee: "", recurring: { frequency: "daily" }, dependsOn: null,
      subtasks: [], notes: "", notesImages: [], attachments: [], timeSpent: 0, createdAt: new Date(now - day).toISOString(), completedAt: null,
    },
    {
      id: uid(), title: "Read: Atomic Habits — ch. 4", description: "",
      priority: "medium", status: "done", dueDate: new Date(now - day * 2).toISOString(),
      category: "Other", tags: ["reading"], assignee: "", recurring: null, dependsOn: null,
      subtasks: [], notes: "Great chapter on identity-based habits.", notesImages: [], attachments: [], timeSpent: 40,
      createdAt: new Date(now - day * 6).toISOString(), completedAt: new Date(now - day * 2).toISOString(),
    },
    {
      id: uid(), title: "Team sync — Caucasus region", description: "Weekly alignment call.",
      priority: "medium", status: "inprogress", dueDate: new Date(now + day * 2).toISOString(),
      category: "TSM", tags: ["meeting"], assignee: "Team", recurring: { frequency: "weekly" }, dependsOn: t1,
      subtasks: [{ id: uid(), title: "Prep agenda", done: true }], notes: "", notesImages: [], attachments: [],
      timeSpent: 10, createdAt: new Date(now - day * 4).toISOString(), completedAt: null,
    },
  ];
}

/* ---------------------------------------------------------------------- */
/* Theme tokens                                                            */
/* ---------------------------------------------------------------------- */

function useThemeTokens(theme) {
  return useMemo(() => {
    const light = {
      bg: "#F7F8FA", surface: "#FFFFFF", surfaceAlt: "#F1F2F6", border: "#E5E7EB",
      text: "#14161A", textMuted: "#6B7280", textFaint: "#9CA3AF", hoverBg: "#F1F2F5", isDark: false,
      shadow: "0 1px 2px rgba(20,22,26,0.04), 0 4px 12px rgba(20,22,26,0.04)",
    };
    const dark = {
      bg: "#0E1015", surface: "#171A21", surfaceAlt: "#1D212B", border: "#262B36",
      text: "#F3F4F6", textMuted: "#9CA3AF", textFaint: "#6B7280", hoverBg: "#1E222B", isDark: true,
      shadow: "0 1px 2px rgba(0,0,0,0.3), 0 8px 24px rgba(0,0,0,0.35)",
    };
    return theme === "dark" ? dark : light;
  }, [theme]);
}

/* ---------------------------------------------------------------------- */
/* Small UI atoms                                                          */
/* ---------------------------------------------------------------------- */

function Pill({ children, color, tk, style }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
      style={{ background: color ? `${color}1A` : tk.surfaceAlt, color: color || tk.textMuted, ...style }}>
      {children}
    </span>
  );
}

function IconBtn({ onClick, title, children, tk, active }) {
  return (
    <button onClick={onClick} title={title} className="p-2 rounded-lg transition-colors shrink-0"
      style={{ background: active ? tk.surfaceAlt : "transparent", color: tk.text }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = tk.hoverBg; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = "transparent"; }}>
      {children}
    </button>
  );
}

function Toast({ toast, tk }) {
  if (!toast) return null;
  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[200] px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 animate-[fadein_.2s_ease]"
      style={{ background: tk.text, color: tk.bg, boxShadow: tk.shadow }}>
      <Check size={15} /> {toast}
    </div>
  );
}

function StatCard({ label, value, color, icon, tk }) {
  return (
    <div className="rounded-2xl p-4 flex-1 min-w-[130px]" style={{ background: tk.surface, border: `1px solid ${tk.border}` }}>
      <div className="flex items-center justify-between mb-3">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${color}1A`, color }}>{icon}</div>
      </div>
      <div className="text-2xl font-bold" style={{ color: tk.text, fontFamily: "Sora, sans-serif" }}>{value}</div>
      <div className="text-xs mt-0.5" style={{ color: tk.textMuted }}>{label}</div>
    </div>
  );
}

function MomentumRing({ tasks, tk, accent }) {
  const total = tasks.length || 1;
  const done = tasks.filter((t) => t.status === "done").length;
  const inprog = tasks.filter((t) => t.status === "inprogress").length;
  const waiting = tasks.filter((t) => t.status === "waiting").length;
  const overdue = tasks.filter((t) => isOverdue(t)).length;
  const todo = Math.max(total - done - inprog - waiting, 0);
  const segs = [
    { v: done, color: "#2DD4BF" }, { v: inprog, color: accent }, { v: waiting, color: "#A78BFA" },
    { v: overdue, color: "#FB7185" }, { v: Math.max(todo - overdue, 0), color: tk.border },
  ];
  const R = 54, C = 2 * Math.PI * R;
  let offset = 0;
  const pct = Math.round((done / total) * 100);
  return (
    <div className="rounded-2xl p-5 flex items-center gap-5" style={{ background: tk.surface, border: `1px solid ${tk.border}` }}>
      <svg width="128" height="128" viewBox="0 0 128 128" className="-rotate-90 shrink-0">
        <circle cx="64" cy="64" r={R} fill="none" stroke={tk.surfaceAlt} strokeWidth="12" />
        {segs.map((s, i) => {
          const len = (s.v / total) * C;
          const el = <circle key={i} cx="64" cy="64" r={R} fill="none" stroke={s.color} strokeWidth="12"
            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} strokeLinecap="butt" />;
          offset += len;
          return el;
        })}
        <text x="64" y="70" textAnchor="middle" fill={tk.text} fontSize="22" fontWeight="700"
          transform="rotate(90 64 64)" style={{ fontFamily: "Sora, sans-serif" }}>{pct}%</text>
      </svg>
      <div className="flex-1">
        <div className="text-sm font-semibold mb-2" style={{ color: tk.text, fontFamily: "Sora, sans-serif" }}>Momentum</div>
        <div className="space-y-1.5">
          {[["Done", "#2DD4BF", done], ["In progress", accent, inprog], ["Waiting", "#A78BFA", waiting], ["Overdue", "#FB7185", overdue], ["To do", tk.textFaint, Math.max(todo - overdue, 0)]].map(([label, color, v]) => (
            <div key={label} className="flex items-center gap-2 text-xs">
              <span className="w-2 h-2 rounded-full" style={{ background: color }} />
              <span style={{ color: tk.textMuted }} className="flex-1">{label}</span>
              <span style={{ color: tk.text }} className="font-medium">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Task card (kanban)                                                      */
/* ---------------------------------------------------------------------- */

function TaskCard({ task, tk, onOpen, onDragStart, categories, taskMap, onToggleDone }) {
  const overdue = isOverdue(task);
  const soon = dueSoon(task);
  const done = task.status === "done";
  const cat = categories.find((c) => c.name === task.category);
  const subDone = task.subtasks.filter((s) => s.done).length;
  const dep = task.dependsOn ? taskMap[task.dependsOn] : null;

  return (
    <div data-task-id={task.id} draggable onDragStart={(e) => onDragStart(e, task.id)} onClick={() => onOpen(task)}
      className="rounded-xl p-3 mb-2.5 cursor-pointer group transition-shadow"
      style={{ background: tk.surface, border: `1px solid ${tk.border}`, borderLeft: `3px solid ${PRIORITY_MAP[task.priority].color}`, boxShadow: tk.shadow }}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          {onToggleDone && <span className="mt-0.5"><DoneBox done={done} onToggle={() => onToggleDone(task.id)} tk={tk} /></span>}
          <div className="text-sm font-medium leading-snug min-w-0"><span style={{ color: tk.text, ...(done ? doneMark(tk) : {}) }}>{task.title}</span></div>
        </div>
        <GripVertical size={14} style={{ color: tk.textFaint }} className="opacity-0 group-hover:opacity-100 shrink-0 mt-0.5" />
      </div>
      {task.description && <div className="text-xs mt-1 line-clamp-2" style={{ color: tk.textMuted }}>{task.description}</div>}
      {dep && (
        <div className="flex items-center gap-1 mt-1.5 text-[11px]" style={{ color: tk.textFaint }}>
          <Link2 size={11} /> After: <span className="truncate">{dep.title}</span>
        </div>
      )}
      <div className="flex items-center flex-wrap gap-1.5 mt-2.5">
        {cat && <Pill color={cat.color} tk={tk}>{cat.name}</Pill>}
        {task.partner && <Pill tk={tk}><User size={10} />{task.partner}</Pill>}
        {task.tags.slice(0, 2).map((t) => (
          <span key={t} className="text-[11px] px-1.5 py-0.5 rounded" style={{ background: tk.surfaceAlt, color: tk.textMuted }}>#{t}</span>
        ))}
        {task.recurring && <Repeat size={11} style={{ color: tk.textFaint }} />}
      </div>
      <div className="flex items-center justify-between mt-2.5 text-[11px]" style={{ color: tk.textFaint }}>
        <div className="flex items-center gap-1" style={{ color: overdue ? "#FB7185" : soon ? "#F5A524" : tk.textFaint, fontFamily: "IBM Plex Mono, monospace" }}>
          {task.dueDate && <><Clock size={11} /> {fmtDate(task.dueDate)}</>}
        </div>
        {task.subtasks.length > 0 && <span>{subDone}/{task.subtasks.length}</span>}
        {task.assignee && <span className="flex items-center gap-1"><User size={11} />{task.assignee}</span>}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Board view                                                               */
/* ---------------------------------------------------------------------- */

function BoardView({ tasks, tk, onOpen, onMove, categories, taskMap, onToggleDone }) {
  const [dragOverCol, setDragOverCol] = useState(null);
  const onDragStart = (e, id) => e.dataTransfer.setData("text/plain", id);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {STATUSES.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.key);
        return (
          <div key={col.key}
            onDragOver={(e) => { e.preventDefault(); setDragOverCol(col.key); }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain"); onMove(id, col.key); setDragOverCol(null); }}
            className="rounded-2xl p-3 transition-colors"
            style={{ background: dragOverCol === col.key ? tk.surfaceAlt : "transparent", border: `1px dashed ${dragOverCol === col.key ? col.color : "transparent"}`, minHeight: 200 }}>
            <div className="flex items-center gap-2 px-1 mb-3">
              <span className="w-2 h-2 rounded-full" style={{ background: col.color }} />
              <span className="text-sm font-semibold" style={{ color: tk.text, fontFamily: "Sora, sans-serif" }}>{col.label}</span>
              <span className="text-xs ml-auto" style={{ color: tk.textFaint }}>{colTasks.length}</span>
            </div>
            {colTasks.map((t) => <TaskCard key={t.id} task={t} tk={tk} onOpen={onOpen} onDragStart={onDragStart} categories={categories} taskMap={taskMap} onToggleDone={onToggleDone} />)}
            {colTasks.length === 0 && <div className="text-xs text-center py-8 rounded-xl" style={{ color: tk.textFaint, border: `1px dashed ${tk.border}` }}>No tasks</div>}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* List view                                                                */
/* ---------------------------------------------------------------------- */

function CheckRow({ checked, label, color, onClick, tk, accent, radio }) {
  return (
    <button onClick={onClick} className="w-full text-left text-sm px-2 py-1.5 rounded-lg flex items-center gap-2"
      style={{ background: checked ? tk.surfaceAlt : "transparent", color: checked ? tk.text : tk.textMuted, fontWeight: checked ? 600 : 400 }}>
      <span className={`w-4 h-4 flex items-center justify-center shrink-0 ${radio ? "rounded-full" : "rounded"}`}
        style={{ border: `1.5px solid ${checked ? accent : tk.border}`, background: checked ? accent : "transparent" }}>
        {checked && <Check size={11} color="#fff" />}
      </span>
      {color && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />}
      <span className="truncate">{label}</span>
    </button>
  );
}

function ColumnFilter({ active, tk, accent, width = 224, children }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const toggle = (e) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) });
    }
    setOpen((o) => !o);
  };
  return (
    <>
      <button ref={btnRef} onClick={toggle} title="Filter this column" className="p-1 rounded shrink-0 hover:opacity-70 relative"
        style={{ color: active ? accent : tk.textFaint }}>
        <Filter size={12} />
        {active && <span className="absolute top-0 right-0 w-1.5 h-1.5 rounded-full" style={{ background: accent }} />}
      </button>
      {open && (
        <div className="fixed inset-0 z-[170]" onClick={(e) => { e.stopPropagation(); setOpen(false); }}>
          <div onClick={(e) => e.stopPropagation()} className="fixed rounded-xl p-2 max-h-80 overflow-y-auto"
            style={{ top: pos.top, left: pos.left, width, background: tk.surface, border: `1px solid ${tk.border}`, boxShadow: tk.shadow }}>
            {children}
          </div>
        </div>
      )}
    </>
  );
}

function ListView({ tasks, tk, onOpen, categories, sortKey, setSortKey, filters, setFilters, accent, onToggleDone }) {
  const GRID = "grid grid-cols-[minmax(240px,1fr)_100px_90px_120px_120px_110px]";
  const toggle = (field, key) => setFilters((f) => ({ ...f, [field]: f[field].includes(key) ? f[field].filter((x) => x !== key) : [...f[field], key] }));
  const setField = (field, value) => setFilters((f) => ({ ...f, [field]: value }));
  const ClearLink = ({ show, onClick }) => (show ? <button onClick={onClick} className="text-[11px] px-2 py-1" style={{ color: accent }}>Clear</button> : null);

  const headers = [
    { key: "title", label: "Task", active: !!filters.title,
      panel: (
        <div className="p-1">
          <input autoFocus value={filters.title} onChange={(e) => setField("title", e.target.value)} placeholder="Title contains…"
            className="w-full text-sm rounded-lg px-2.5 py-1.5 outline-none" style={{ background: tk.surfaceAlt, color: tk.text, border: `1px solid ${tk.border}` }} />
          <ClearLink show={!!filters.title} onClick={() => setField("title", "")} />
        </div>
      ) },
    { key: "status", label: "Status", active: filters.statuses.length > 0,
      panel: (<>
        {STATUSES.map((o) => <CheckRow key={o.key} tk={tk} accent={accent} label={o.label} color={o.color} checked={filters.statuses.includes(o.key)} onClick={() => toggle("statuses", o.key)} />)}
        <ClearLink show={filters.statuses.length > 0} onClick={() => setField("statuses", [])} />
      </>) },
    { key: "priority", label: "Priority", active: filters.priorities.length > 0,
      panel: (<>
        {PRIORITIES.map((o) => <CheckRow key={o.key} tk={tk} accent={accent} label={o.label} color={o.color} checked={filters.priorities.includes(o.key)} onClick={() => toggle("priorities", o.key)} />)}
        <ClearLink show={filters.priorities.length > 0} onClick={() => setField("priorities", [])} />
      </>) },
    { key: "dueDate", label: "Due", active: !!filters.due,
      panel: (<>
        {DUE_OPTIONS.map((o) => <CheckRow key={o.key} radio tk={tk} accent={accent} label={o.label} checked={filters.due === o.key} onClick={() => setField("due", filters.due === o.key ? "" : o.key)} />)}
        <ClearLink show={!!filters.due} onClick={() => setField("due", "")} />
      </>) },
    { key: "category", label: "Category", active: filters.categories.length > 0,
      panel: (<>
        {categories.map((o) => <CheckRow key={o.name} tk={tk} accent={accent} label={o.name} color={o.color} checked={filters.categories.includes(o.name)} onClick={() => toggle("categories", o.name)} />)}
        <ClearLink show={filters.categories.length > 0} onClick={() => setField("categories", [])} />
      </>) },
    { key: "partner", label: "Partner", active: filters.partners.length > 0,
      panel: (<>
        {PARTNERS.map((o) => <CheckRow key={o} tk={tk} accent={accent} label={o} checked={filters.partners.includes(o)} onClick={() => toggle("partners", o)} />)}
        <ClearLink show={filters.partners.length > 0} onClick={() => setField("partners", [])} />
      </>) },
  ];

  return (
    <div className="rounded-2xl overflow-x-auto" style={{ background: tk.surface, border: `1px solid ${tk.border}` }}>
      <div style={{ minWidth: 820 }}>
        <div className={`${GRID} px-4 py-2.5 text-xs font-semibold`} style={{ borderBottom: `1px solid ${tk.border}`, color: tk.textMuted }}>
          {headers.map((c) => (
            <div key={c.key} className="flex items-center gap-0.5 min-w-0">
              <button onClick={() => setSortKey(c.key)} className="text-left flex items-center gap-1 hover:opacity-70" title="Sort">
                {c.label} {sortKey === c.key && <ChevronDown size={12} />}
              </button>
              <ColumnFilter active={c.active} tk={tk} accent={accent} width={c.key === "category" ? 220 : 200}>{c.panel}</ColumnFilter>
            </div>
          ))}
        </div>
        {tasks.length === 0 && <div className="p-8 text-center text-sm" style={{ color: tk.textFaint }}>No tasks match your filters.</div>}
        {tasks.map((t) => {
          const cat = categories.find((c) => c.name === t.category);
          const overdue = isOverdue(t);
          const done = t.status === "done";
          return (
            <div key={t.id} data-task-id={t.id} onClick={() => onOpen(t)}
              className={`${GRID} px-4 py-3 items-center cursor-pointer text-sm`}
              style={{ borderBottom: `1px solid ${tk.border}` }}
              onMouseEnter={(e) => e.currentTarget.style.background = tk.hoverBg}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
              <div className="flex items-center gap-2 pr-2 min-w-0">
                {onToggleDone && <DoneBox done={done} onToggle={() => onToggleDone(t.id)} tk={tk} />}
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: PRIORITY_MAP[t.priority].color }} />
                <span className="truncate" style={{ color: tk.text, ...(done ? doneMark(tk) : {}) }}>{t.title}</span>
                {t.recurring && <Repeat size={12} style={{ color: tk.textFaint }} className="shrink-0" />}
              </div>
              <span className="text-xs font-medium" style={{ color: STATUS_MAP[t.status].color }}>{STATUS_MAP[t.status].label}</span>
              <span style={{ color: PRIORITY_MAP[t.priority].color }} className="text-xs font-medium">{PRIORITY_MAP[t.priority].label}</span>
              <span className="text-xs" style={{ color: overdue ? "#FB7185" : tk.textMuted, fontFamily: "IBM Plex Mono, monospace" }}>{fmtDate(t.dueDate)}</span>
              {cat ? <Pill color={cat.color} tk={tk}>{cat.name}</Pill> : <span style={{ color: tk.textFaint }} className="text-xs">—</span>}
              {t.partner ? <Pill tk={tk}>{t.partner}</Pill> : <span style={{ color: tk.textFaint }} className="text-xs">—</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Week board (Mon–Sun columns)                                             */
/* ---------------------------------------------------------------------- */

function WeekBoardView({ tasks, tk, accent, onOpen, onReschedule, onCreateOnDate, categories, taskMap, focusDate, setFocusDate, now, mode, setMode, onToggleDone }) {
  const [dragOverKey, setDragOverKey] = useState(null);
  const [weekInput, setWeekInput] = useState("");
  const monday = startOfIsoWeek(focusDate);
  const info = isoWeekInfo(monday);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const isCurrent = monday.getTime() === startOfIsoWeek(now).getTime();
  const todayKey = dateKey(now);

  const byDay = useMemo(() => {
    const map = {};
    tasks.forEach((t) => {
      if (!t.dueDate) return;
      const k = dateKey(t.dueDate);
      (map[k] = map[k] || []).push(t);
    });
    Object.values(map).forEach((arr) => arr.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)));
    return map;
  }, [tasks]);

  const weekTasks = days.flatMap((d) => byDay[dateKey(d)] || []);
  const doneCount = weekTasks.filter((t) => t.status === "done").length;

  const applyWeekInput = () => {
    const n = parseInt(weekInput, 10);
    setWeekInput("");
    if (!n) return;
    setFocusDate(mondayOfIsoWeek(info.year, Math.min(Math.max(n, 1), isoWeeksInYear(info.year))));
  };

  const onDragStart = (e, id) => e.dataTransfer.setData("text/plain", id);
  const onDropDay = (e, d) => {
    e.preventDefault();
    setDragOverKey(null);
    const id = e.dataTransfer.getData("text/plain");
    const t = taskMap[id];
    if (!t || !t.dueDate) return;
    const od = new Date(t.dueDate);
    const nd = new Date(d);
    nd.setHours(od.getHours(), od.getMinutes(), 0, 0);
    onReschedule(id, nd.toISOString());
  };

  const navBtn = (label, onClick, active) => (
    <button onClick={onClick} className="text-xs px-3 py-1.5 rounded-lg font-medium"
      style={{ background: active ? accent : tk.surfaceAlt, color: active ? "#fff" : tk.text }}>{label}</button>
  );

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div>
          <div className="text-lg font-bold" style={{ color: tk.text, fontFamily: "Sora, sans-serif" }}>
            Week {info.week} <span className="text-sm font-medium" style={{ color: tk.textMuted }}>· {fmtDay(days[0])} – {fmtDay(days[6])}, {days[6].getFullYear()}</span>
          </div>
          <div className="text-xs mt-0.5" style={{ color: tk.textFaint }}>{weekTasks.length} tasks · {doneCount} done</div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {navBtn("‹ Previous", () => setFocusDate(addDays(monday, -7)), false)}
          {navBtn("Current week", () => setFocusDate(new Date()), isCurrent)}
          {navBtn("Next ›", () => setFocusDate(addDays(monday, 7)), false)}
          <ModeToggle mode={mode} setMode={setMode} tk={tk} accent={accent} />
          <div className="flex items-center gap-1.5 rounded-lg px-2 py-1" style={{ background: tk.surfaceAlt }}>
            <span className="text-xs" style={{ color: tk.textMuted }}>Week №</span>
            <input type="number" min={1} max={53} value={weekInput} placeholder={String(info.week)}
              onChange={(e) => setWeekInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") applyWeekInput(); }}
              onBlur={applyWeekInput}
              className="w-12 text-xs text-center bg-transparent outline-none" style={{ color: tk.text, fontFamily: "IBM Plex Mono, monospace" }} />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(7, minmax(170px, 1fr))" }}>
          {days.map((d) => {
            const k = dateKey(d);
            const colTasks = byDay[k] || [];
            const isToday = k === todayKey;
            const dragOver = dragOverKey === k;
            return (
              <div key={k}
                onDragOver={(e) => { e.preventDefault(); setDragOverKey(k); }}
                onDragLeave={() => setDragOverKey((cur) => (cur === k ? null : cur))}
                onDrop={(e) => onDropDay(e, d)}
                className="rounded-2xl p-2.5 transition-colors group"
                style={{ background: dragOver ? tk.surfaceAlt : "transparent", border: `1px ${dragOver ? "dashed" : "solid"} ${dragOver || isToday ? accent : tk.border}`, minHeight: 240 }}>
                <div className="flex items-center gap-2 px-1 mb-3">
                  <span className="text-sm font-semibold" style={{ color: isToday ? accent : tk.text, fontFamily: "Sora, sans-serif" }}>
                    {d.toLocaleDateString(undefined, { weekday: "short" })} <span style={{ fontFamily: "IBM Plex Mono, monospace" }}>{d.getDate()}</span>
                  </span>
                  <span className="text-xs ml-auto" style={{ color: tk.textFaint }}>{colTasks.length}</span>
                  <button onClick={() => onCreateOnDate(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0))} title="Add task"
                    className="opacity-0 group-hover:opacity-100" style={{ color: tk.textFaint }}><Plus size={14} /></button>
                </div>
                {colTasks.map((t) => mode === "list"
                  ? <CompactRow key={t.id} task={t} tk={tk} onOpen={onOpen} onToggleDone={onToggleDone} onDragStart={onDragStart} />
                  : <TaskCard key={t.id} task={t} tk={tk} onOpen={onOpen} onDragStart={onDragStart} categories={categories} taskMap={taskMap} onToggleDone={onToggleDone} />)}
                {colTasks.length === 0 && <div className="text-xs text-center py-6 rounded-xl" style={{ color: tk.textFaint, border: `1px dashed ${tk.border}` }}>No tasks</div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
