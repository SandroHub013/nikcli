/**
 * «Togli dai progetti»: taking one row out of the sidebar's column.
 *
 * The column is built from the recents, so a row leaves it when its entry
 * leaves them; nothing on disk is touched. Pure functions over plain data, so
 * the rule that decides when the verb is offered is the same one that decides
 * whether it runs, and both can be tested without a window.
 */

import { type RecentEntry, recentKey, removeRecent } from "../host/recent"
import { type Workspace } from "./workspace-tree"

/** The project that is open: what the column's active row is matched against. */
export interface OpenProject {
  root?: string
  name?: string
}

/**
 * Whether the row can be taken out without losing anything.
 *
 * Not with a session open: removing a row must never close one, and «Chiudi
 * tutte le sessioni» is in the same menu. Not the project that is open either:
 * the workbench draws that one in the column whether it is in the recents or
 * not, and the title would keep showing it, so the verb would do nothing the
 * user can see. The match is the column's own (`isWorkspaceActive`): root or name.
 */
export function canForgetSpace(workspace: Workspace, open: OpenProject | undefined): boolean {
  if (workspace.sessions.length > 0) return false
  if (open?.root && workspace.path && recentKey(workspace.path) === recentKey(open.root)) return false
  if (open?.root && recentKey(workspace.id) === recentKey(open.root)) return false
  if (open?.name && workspace.name === open.name) return false
  return true
}

/**
 * The recents without this row's entry, and what the undo needs to put it back.
 * Undefined when the row cannot be taken out or has no entry to take.
 */
export function forgetSpace(
  recents: readonly RecentEntry[],
  workspaces: readonly Workspace[],
  id: string,
  open: OpenProject | undefined,
): { recents: RecentEntry[]; entry: RecentEntry; index: number } | undefined {
  const workspace = workspaces.find((candidate) => candidate.id === id)
  if (!workspace || !canForgetSpace(workspace, open)) return undefined
  const key = recentKey(workspace.path ?? workspace.id)
  const index = recents.findIndex((entry) => recentKey(entry.root) === key)
  if (index < 0) return undefined
  const entry = recents[index]!
  return { recents: removeRecent(recents, entry.root), entry, index }
}

/** The undo: the entry back at its place, unless it is already there (opened again meanwhile). */
export function restoreSpace(recents: readonly RecentEntry[], entry: RecentEntry, index: number): RecentEntry[] {
  const key = recentKey(entry.root)
  if (recents.some((candidate) => recentKey(candidate.root) === key)) return [...recents]
  const next = [...recents]
  next.splice(Math.min(Math.max(index, 0), next.length), 0, entry)
  return next
}
