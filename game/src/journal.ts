/**
 * Журнал игры: каждое действие игрока с отметкой времени.
 * При запуске через `npm run dev` записи уходят на сервер разработки и ложатся в game/logs/<сеанс>.jsonl.
 * Копия хранится в браузере — на случай, если сервер не ответил; её можно скачать кнопкой в меню.
 * В собранной игре (без сервера разработки) журнал остаётся только в браузере.
 */

const STORE_KEY = 'chai-i-alibi:journal';
const SESSION_KEY = 'chai-i-alibi:journal-session';
const MAX_STORED = 5000;

export interface JournalEntry {
  session: string;
  n: number;
  time: string;
  /** Секунд с начала сеанса. */
  at: number;
  type: string;
  data?: unknown;
}

function stamp(): string {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function openSession(): { id: string; start: number; n: number } {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // начинаем новый сеанс
  }
  return { id: stamp(), start: Date.now(), n: 0 };
}

const session = openSession();
let queue: JournalEntry[] = [];
let sending = false;

function keepSession() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // не страшно
  }
}

function store(entry: JournalEntry) {
  try {
    const all: JournalEntry[] = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]');
    all.push(entry);
    localStorage.setItem(STORE_KEY, JSON.stringify(all.slice(-MAX_STORED)));
  } catch {
    // не страшно
  }
}

async function flush() {
  if (sending || queue.length === 0 || !import.meta.env.DEV) return;
  sending = true;
  const batch = queue;
  queue = [];
  let sent = false;
  try {
    const res = await fetch('/__journal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
      keepalive: true,
    });
    sent = res.ok;
  } catch {
    sent = false;
  }
  // Сервер не ответил: вернём записи в очередь и попробуем со следующим действием.
  if (!sent) queue = [...batch, ...queue];
  sending = false;
  if (sent && queue.length > 0) void flush();
}

export function record(type: string, data?: unknown) {
  const entry: JournalEntry = {
    session: session.id,
    n: ++session.n,
    time: new Date().toISOString(),
    at: Math.round((Date.now() - session.start) / 100) / 10,
    type,
    ...(data === undefined ? {} : { data }),
  };
  keepSession();
  store(entry);
  queue.push(entry);
  void flush();
}

export function sessionId(): string {
  return session.id;
}

/** Скачать копию журнала из браузера одним файлом. */
export function downloadJournal() {
  const all: JournalEntry[] = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]');
  const blob = new Blob([all.map((e) => JSON.stringify(e)).join('\n') + '\n'], { type: 'application/x-ndjson' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `chai-i-alibi-journal-${stamp()}.jsonl`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Любое нажатие на кнопку или карту — чтобы в журнал попало и то, что не описано отдельно. */
export function watchClicks() {
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as HTMLElement | null)?.closest('button, select');
      if (!el) return;
      const title = el.querySelector('h3, h4')?.textContent ?? el.textContent ?? '';
      record('click', { text: title.trim().slice(0, 60), disabled: (el as HTMLButtonElement).disabled || undefined });
    },
    true,
  );
  window.addEventListener('error', (e) => record('error', { message: e.message }));
  document.addEventListener('visibilitychange', () => record(document.hidden ? 'tab-hidden' : 'tab-visible'));
}
