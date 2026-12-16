export const OBJECTIVE_TEXT_LIMIT = 120;

const assignmentsPrefix = 'zerconda-objectives-v2:assigned:';
const completionsPrefix = 'zerconda-objectives-v2:completed:';

function browserStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

// owner: objectives every player starts with (added once; they can be completed or removed like any other)
const BUILT_IN = [
  {id: 'builtin-skydive-dave', text: 'See skydive instructor Dave at the Airport', assignedAt: '2026-12-16T00:00:00.000Z'},
];

export function createObjectiveStore({storage = browserStorage(), isAdmin = () => false} = {}) {
  try {
    for (const entry of BUILT_IN) {
      const seeded = 'zerconda-objectives-v2:seeded:' + entry.id;
      if (storage && !storage.getItem(seeded)) {
        storage.setItem(assignmentsPrefix + entry.id, JSON.stringify(entry));
        storage.setItem(seeded, '1');
      }
    }
  } catch {}

  function read(key) {
    try {
      const entry = JSON.parse(storage?.getItem(key) ?? 'null');
      return typeof entry?.id === 'string' && typeof entry.text === 'string' &&
        typeof entry.assignedAt === 'string' ? entry : null;
    } catch {
      return null;
    }
  }

  function entries(prefix) {
    const found = [];
    if (!storage) return found;
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const entry = read(key);
      if (entry && key === prefix + entry.id) found.push(entry);
    }
    return found;
  }

  function write(key, entry) {
    if (!storage) throw new Error('Objective storage is unavailable.');
    storage.setItem(key, JSON.stringify(entry));
  }

  function assignments() {
    return entries(assignmentsPrefix).sort((a, b) => a.assignedAt.localeCompare(b.assignedAt));
  }

  function completed() {
    return entries(completionsPrefix)
      .filter(entry => typeof entry.completedAt === 'string')
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  }

  return {
    assignments,
    completed,
    active() {
      const completedIds = new Set(completed().map(entry => entry.id));
      return assignments().filter(entry => !completedIds.has(entry.id));
    },
    add(text) {
      if (!isAdmin()) throw new Error('Admin sign-in is required.');
      const label = typeof text === 'string' ? text.trim() : '';
      if (!label || label.length > OBJECTIVE_TEXT_LIMIT) {
        throw new Error(`Enter an objective of 1–${OBJECTIVE_TEXT_LIMIT} characters.`);
      }
      const entry = {id: globalThis.crypto.randomUUID(), text: label, assignedAt: new Date().toISOString()};
      write(assignmentsPrefix + entry.id, entry);
      return entry;
    },
    remove(id) {
      if (!isAdmin()) throw new Error('Admin sign-in is required.');
      const key = assignmentsPrefix + id;
      if (!read(key)) return false;
      storage.removeItem(key);
      return true;
    },
    redo(id) {
      const done = read(completionsPrefix + id);
      if (!done) return false;
      const {completedAt, ...entry} = done;
      if (!read(assignmentsPrefix + id)) write(assignmentsPrefix + id, entry);
      storage.removeItem(completionsPrefix + id);
      globalThis.dispatchEvent?.(new CustomEvent('zerconda-objective-redo', {detail: {id}}));
      return true;
    },
    complete(id) {
      const entry = read(assignmentsPrefix + id);
      if (!entry || read(completionsPrefix + id)) return false;
      write(completionsPrefix + id, {...entry, completedAt: new Date().toISOString()});
      return true;
    },
  };
}
