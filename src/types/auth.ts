import { Timestamp } from "firebase/firestore";
import { UserPreferences } from "./preferences";
import type { PageKey } from "@/lib/access/pages";
import type { StoredRole } from "@/lib/members/rank";
import type { Member } from "./member";

export interface User {
  id: string;
  email: string;
  name: string;
  orgId: string;
  role: StoredRole;
  /** See `Member.departmentId`. Absent or null means unassigned. */
  departmentId?: string | null;
  /** The pages they were given; absent means all of them. Read it through `canOpenPage`. */
  pageAccess?: PageKey[] | null;
  /* Presence, as `Member` carries it — see `lib/members/presence`. */
  operationalStatus?: Member["operationalStatus"];
  manualOverride?: boolean;
  lastActivity?: Timestamp;
  inCallAt?: Timestamp | null;
  statusMessage?: Member["statusMessage"];
  photoURL?: string | null;
  photoPublicId?: string | null;
  /** See `Member.bannerURL`. */
  bannerURL?: string | null;
  bannerPublicId?: string | null;
  /** Partial on purpose — read it through `resolvePreferences`. */
  preferences?: Partial<UserPreferences>;
  createdAt: Timestamp;
}

export interface AuthState {
  user: User | null;
  loading: boolean;
}
