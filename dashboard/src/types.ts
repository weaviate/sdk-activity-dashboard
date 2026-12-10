/** Shape of data/snapshot.json, written by pipeline/build.py. */

export type Group = "team" | "org" | "community";
export type Kind = "issue" | "pr";
export type Status = "draft" | "team-wip" | "unanswered" | "awaiting-team" | "awaiting-author";

export interface Item {
  sdk: string;
  kind: Kind;
  number: number;
  group: Group;
  /** ISO minute timestamps, UTC. */
  created: string;
  /** When the item became ready for attention; later than `created` for PRs opened as drafts. */
  start: string;
  closed: string | null;
  state: "open" | "closed" | "merged";
  /** First comment, review, or close by an SDK team member other than the author. */
  firstResponse: string | null;
  notPlanned?: boolean;
  // Present only on open items:
  title?: string;
  labels?: string[];
  comments?: number;
  status?: Status;
  waitingSince?: string | null;
  lastActivity?: string;
}

export interface Sdk {
  id: string;
  label: string;
  repo: string;
  fetchedAt: string;
  botItemsExcluded: number;
}

export interface ContributorRow {
  sdk: string;
  group: Exclude<Group, "team">;
  year: number;
  authors: number;
  firstTime: number;
}

/** External PR authorship in the 12 months before the fetch; counts only. */
export interface Participation {
  sdk: string;
  prs: number;
  authors: number;
  /** PRs opened by the three most active external authors. */
  top3Prs: number;
  /** PRs that were their author's first external PR to this repository. */
  firstTimePrs: number;
  authorsWithMerge: number;
  repeatMergedAuthors: number;
}

export interface Snapshot {
  schemaVersion: number;
  asOf: string;
  builtAt: string;
  sdks: Sdk[];
  items: Item[];
  contributors: ContributorRow[];
  participation: Participation[];
}
