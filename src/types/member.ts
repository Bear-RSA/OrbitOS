import { Timestamp } from "firebase/firestore";
import type { AccessGrant, PageKey } from "@/lib/access/pages";
import type { StoredRole } from "@/lib/members/rank";

export interface Member {
  id: string;
  email: string;
  name: string;
  orgId: string;
  role: StoredRole;
  roleDescriptor?: string;
  /** See `types/department`. Absent or null means unassigned. */
  departmentId?: string | null;
  /** The pages they were given; absent means all of them. Read it through `canOpenPage`. */
  pageAccess?: PageKey[] | null;
  operationalStatus?: "available" | "focused" | "busy" | "dnd" | "away" | "offline";
  /** Set when the person chose their status in Settings rather than "auto". */
  manualOverride?: boolean;
  lastActivity?: Timestamp;
  /** When they joined the call they are in now, or null. See `lib/members/presence`. */
  inCallAt?: Timestamp | null;
  /** A line about where they are, with an optional expiry. See `statusMessageOf`. */
  statusMessage?: {
    text: string;
    expiresAt: Timestamp | null;
    outOfOffice?: boolean;
  } | null;
  photoURL?: string | null;
  photoPublicId?: string | null;
  /** The wide image across the top of their profile card. None shows their department's colour. */
  bannerURL?: string | null;
  bannerPublicId?: string | null;
  /** How they look in the virtual office. Read it through `lookOf` in `lib/office/avatar`. */
  officeAvatar?: unknown;
  createdAt: Timestamp;
}

export interface MemberInvite {
  id: string;
  orgId: string;
  email: string;
  invitedBy: string;
  role: "MEMBER";
  /** "revoked": withdrawn from Admin Tools before anyone used it. */
  status: "pending" | "accepted" | "expired" | "revoked";
  token: string;
  /** What they get on joining. Absent on invites sent before access could be chosen: everything. */
  access?: AccessGrant;
  createdAt: Timestamp;
  expiresAt: Timestamp;
  acceptedBy?: string;
  acceptedAt?: Timestamp;
  revokedBy?: string;
  revokedAt?: Timestamp;
}
