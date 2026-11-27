import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";

// "Lost" is a default terminal phase so every deals board can end as a loss
// even before any contact is moved into it.
const DEFAULT_COLUMNS = {
  deals: ["Qualified", "Interested", "Negotiation", "Proposal", "Won", "Lost"],
  projects: ["Backlog", "In Progress", "Review", "Done"],
  events: ["Planning", "Confirmed", "In Progress", "Completed"],
};
const BOARDS = ["deals", "projects", "events"];
const STORAGE_KEY = "kanban_columns_v2";
const CUSTOM_BOARDS_KEY = "kanban_custom_boards";

// Turn a board key like "my_pipeline" into "My Pipeline" for display.
function capitalizeBoard(key) {
  return key.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

export function getCustomBoards() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_BOARDS_KEY)) || []; } catch { return []; }
}
export function saveCustomBoards(boards) {
  localStorage.setItem(CUSTOM_BOARDS_KEY, JSON.stringify(boards));
}
export function getAllBoards() {
  return [...BOARDS, ...getCustomBoards()];
}

export function loadColumns() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : DEFAULT_COLUMNS;
  } catch {
    return DEFAULT_COLUMNS;
  }
}

export function saveColumns(cols) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cols));
}

export function getBoardColumns(board) {
  const cols = loadColumns();
  return (cols?.[board] && cols[board].length) ? cols[board] : (DEFAULT_COLUMNS[board] || []);
}

// Database-backed column storage — syncs across Base44 editor + published site.
// Robust to transient list failures: lists more records, upserts a single
// source-of-truth, and removes duplicates so custom phases never get
// overwritten by a stale default record.
export async function loadColumnsFromDB() {
  try {
    const configs = await base44.entities.KanbanConfig.list("-updated_date", 50);
    if (configs?.length && configs[0]?.columns) {
      const cols = configs[0].columns;
      // Merge with defaults so every board is always present (a partial DB
      // record must never blank out projects/events) while keeping custom boards.
      const merged = { ...DEFAULT_COLUMNS };
      const allBoards = [...BOARDS, ...getCustomBoards()];
      for (const b of allBoards) {
        if (Array.isArray(cols[b]) && cols[b].length) merged[b] = cols[b];
      }
      for (const b of Object.keys(cols)) {
        if (!merged[b]) merged[b] = cols[b];
      }
      return merged;
    }
  } catch {}
  return null;
}

export async function saveColumnsToDB(cols) {
  try {
    const configs = await base44.entities.KanbanConfig.list("-updated_date", 50);
    if (configs?.length) {
      await base44.entities.KanbanConfig.update(configs[0].id, { columns: cols });
      // Collapse any duplicate records into the single most-recent one.
      for (const c of configs.slice(1)) {
        await base44.entities.KanbanConfig.delete(c.id).catch(() => {});
      }
    } else {
      await base44.entities.KanbanConfig.create({ columns: cols });
    }
  } catch (e) { console.error("KanbanConfig save error:", e); }
}

// Merge any new phases into a board's column config and persist to DB +
// localStorage. Used by the Kanban self-heal so a phase a contact is in
// (set from a contact card / call card) automatically becomes a visible,
// permanent column instead of getting silently dropped on reload.
export async function ensureBoardPhases(board, phases) {
  if (!board || !Array.isArray(phases) || !phases.length) return null;
  try {
    const dbCols = (await loadColumnsFromDB()) || { ...DEFAULT_COLUMNS };
    const current = (dbCols[board] && dbCols[board].length) ? dbCols[board] : (DEFAULT_COLUMNS[board] || []);
    const extras = phases.filter(p => p && !current.includes(p));
    if (!extras.length) return dbCols;
    const merged = { ...dbCols, [board]: [...current, ...extras] };
    await saveColumnsToDB(merged);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch {}
    return merged;
  } catch (e) { console.error("ensureBoardPhases error:", e); return null; }
}

// React hook: DB-backed columns for a board, falling back to localStorage then
// defaults. Used by every phase dropdown (contact cards, opportunity modals,
// pipeline timeline) so custom phases show up everywhere, not just the Kanban.
// Subscribes to KanbanConfig realtime changes so every open component updates
// the instant phases are reordered or added on the Kanban page.
export function useBoardColumns(board) {
  const [cols, setCols] = useState(() => getBoardColumns(board));
  useEffect(() => {
    let active = true;
    const fetchDB = () => loadColumnsFromDB().then(db => {
      if (!active || !db) return;
      const list = (db[board] && db[board].length) ? db[board] : getBoardColumns(board);
      setCols(list);
    }).catch(() => {});
    fetchDB();
    // Realtime: when any KanbanConfig record changes (phase added/renamed/
    // reordered on the Kanban page), re-fetch so dropdowns everywhere update.
    const unsub = base44.entities.KanbanConfig?.subscribe?.(() => { fetchDB(); });
    return () => { active = false; if (unsub) unsub(); };
  }, [board]);
  return cols;
}

// Phase descriptions — per-board map of { phaseName: description }. Stored
// locally (mirrors the color-legend pattern); kept lightweight on purpose.
const PHASE_DESC_KEY = "kanban_phase_desc_v1";
export function loadPhaseDescriptions(board) {
  try { const d = JSON.parse(localStorage.getItem(PHASE_DESC_KEY)) || {}; return d[board] || {}; } catch { return {}; }
}
export function savePhaseDescriptions(board, map) {
  try { const d = JSON.parse(localStorage.getItem(PHASE_DESC_KEY)) || {}; d[board] = map; localStorage.setItem(PHASE_DESC_KEY, JSON.stringify(d)); } catch {}
}

// ─────────────────────────────────────────────────────────────
// Board-level management (add / rename / delete pipelines).
// Board key = internal ID (never changes); board_names[key] = display name.
// This means renaming a pipeline never breaks Opportunity.board references.
// ─────────────────────────────────────────────────────────────

// Load the full board config from DB: { columns, boardNames, boardOrder }.
// Also migrates any localStorage-only custom boards into the DB record.
export async function loadBoardConfig() {
  try {
    const configs = await base44.entities.KanbanConfig.list("-updated_date", 50);
    const localCustom = getCustomBoards();
    if (configs?.length && configs[0]?.columns) {
      const config = configs[0];
      const columns = { ...DEFAULT_COLUMNS };
      // Merge DB columns (includes custom boards)
      for (const [k, v] of Object.entries(config.columns)) {
        if (Array.isArray(v) && v.length) columns[k] = v;
      }
      // Migrate localStorage-only custom boards that aren't in DB yet
      for (const k of localCustom) {
        if (!columns[k]) columns[k] = ["New", "In Progress", "Done"];
      }
      const boardNames = { ...(config.board_names || {}) };
      const boardOrder = [...(config.board_order || [])];
      // Derive names for any keys missing from board_names
      const allKeys = Object.keys(columns);
      for (const k of allKeys) {
        if (!boardNames[k]) boardNames[k] = capitalizeBoard(k);
      }
      // Derive order: start with BOARDS defaults, then any in boardOrder, then new keys
      const mergedOrder = [...BOARDS];
      for (const k of boardOrder) {
        if (allKeys.includes(k) && !mergedOrder.includes(k)) mergedOrder.push(k);
      }
      for (const k of localCustom) {
        if (!mergedOrder.includes(k)) mergedOrder.push(k);
      }
      for (const k of allKeys) {
        if (!mergedOrder.includes(k)) mergedOrder.push(k);
      }
      // If migration added boards, persist back to DB
      const needsPersist = localCustom.some(k => !config.columns?.[k]);
      if (needsPersist) {
        await saveBoardConfig({ columns, boardNames, boardOrder: mergedOrder });
      }
      return { columns, boardNames, boardOrder: mergedOrder };
    }
    // No DB record yet — build from localStorage
    const localCols = loadColumns();
    const allKeys = [...BOARDS, ...localCustom];
    const columns = {};
    const boardNames = {};
    for (const k of allKeys) {
      columns[k] = localCols[k] || DEFAULT_COLUMNS[k] || ["New", "In Progress", "Done"];
      boardNames[k] = capitalizeBoard(k);
    }
    return { columns, boardNames, boardOrder: allKeys };
  } catch (e) {
    console.error("loadBoardConfig error:", e);
    return null;
  }
}

// Save full board config (columns + board_names + board_order) to DB.
export async function saveBoardConfig({ columns, boardNames, boardOrder }) {
  try {
    const configs = await base44.entities.KanbanConfig.list("-updated_date", 50);
    const payload = { columns, board_names: boardNames, board_order: boardOrder };
    if (configs?.length) {
      await base44.entities.KanbanConfig.update(configs[0].id, payload);
      for (const c of configs.slice(1)) {
        await base44.entities.KanbanConfig.delete(c.id).catch(() => {});
      }
    } else {
      await base44.entities.KanbanConfig.create(payload);
    }
  } catch (e) { console.error("saveBoardConfig error:", e); }
}

// Add a new pipeline. key is the internal ID; displayName is what the user sees.
export async function addBoard(key, displayName) {
  const config = (await loadBoardConfig()) || {
    columns: { ...DEFAULT_COLUMNS },
    boardNames: {},
    boardOrder: [...BOARDS],
  };
  if (config.columns[key]) return config;
  config.columns[key] = ["New", "In Progress", "Done"];
  config.boardNames[key] = displayName;
  if (!config.boardOrder.includes(key)) config.boardOrder.push(key);
  await saveBoardConfig(config);
  // Keep localStorage in sync for backward compat
  saveColumns(config.columns);
  const custom = config.boardOrder.filter(k => !BOARDS.includes(k));
  saveCustomBoards(custom);
  return config;
}

// Rename a pipeline — only updates the display name, never the key,
// so Opportunity.board references stay valid.
export async function renameBoard(key, newName) {
  const config = await loadBoardConfig();
  if (!config) return;
  config.boardNames[key] = newName;
  await saveBoardConfig(config);
}

// Delete a pipeline. Opportunities keep their board field but won't be visible
// on any board tab until the board is re-created with the same key.
export async function deleteBoard(key) {
  const config = await loadBoardConfig();
  if (!config) return;
  delete config.columns[key];
  delete config.boardNames[key];
  config.boardOrder = config.boardOrder.filter(k => k !== key);
  await saveBoardConfig(config);
  saveColumns(config.columns);
  const custom = config.boardOrder.filter(k => !BOARDS.includes(k));
  saveCustomBoards(custom);
}

// React hook: returns [{ key, name }] for all pipelines, subscribed to
// KanConfig realtime changes so every tab/list updates the instant a pipeline
// is added, renamed, or deleted on any page.
export function useAllBoards() {
  const [boards, setBoards] = useState(() => {
    const custom = getCustomBoards();
    return [...BOARDS, ...custom].map(k => ({ key: k, name: capitalizeBoard(k) }));
  });

  useEffect(() => {
    let active = true;
    const fetch = () => loadBoardConfig().then(cfg => {
      if (!active || !cfg) return;
      setBoards(cfg.boardOrder.map(k => ({ key: k, name: cfg.boardNames[k] || capitalizeBoard(k) })));
    }).catch(() => {});
    fetch();
    const unsub = base44.entities.KanbanConfig?.subscribe?.(() => { fetch(); });
    return () => { active = false; if (unsub) unsub(); };
  }, []);

  return boards;
}

export { DEFAULT_COLUMNS, BOARDS, STORAGE_KEY };