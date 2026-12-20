import { adminDb } from "@/lib/firebase/admin";
import { normaliseRole, RANK_LABEL } from "@/lib/members/rank";
import type { DeskRole, DeskWho } from "./roles";
import { isDeskOrg } from "./access-client";

/* ------------------------------------------------------------------ */
/*  The sales desk's people                                            */
/*                                                                     */
/*  Who they are comes from OrbitOS: the workspace's members. What the */
/*  desk adds is kept in organizations/{orgId}/deskUsers/{uid}:        */
/*                                                                     */
/*    role         admin or employee, when an admin has chosen one     */
/*    title        job title shown on the desk (co-founders' titles    */
/*                 are fixed below instead)                            */
/*    rate, flat   commission: % of the build, rand per client won     */
/*    mail         Zoho address, server, and sealed app password       */
/*                                                                     */
/*  Until an admin chooses, Owners and Executives are desk admins and  */
/*  everyone else is an employee. An Owner is always an admin, so the  */
/*  desk can never be left without one.                                */
/* ------------------------------------------------------------------ */

export interface DeskMail {
  host: string;
  user: string;
  pass: string;
}

interface StoredDeskUser {
  role?: unknown;
  title?: unknown;
  rate?: unknown;
  flat?: unknown;
  mail?: Partial<DeskMail> | null;
}

export interface DeskPerson {
  uid: string;
  name: string;
  role: DeskRole;
  /** Their rank in OrbitOS, in words. */
  rank: string;
  /** An Owner, whose desk access cannot be lowered. */
  locked: boolean;
  title: string;
  /** A co-founder, whose title is fixed here and not edited on the desk. */
  founder: boolean;
  rate: number;
  flat: number;
  mail: { user: string; host: string; ready: boolean };
}

export interface DeskUserFields {
  role?: DeskRole;
  title?: string;
  rate?: number;
  flat?: number;
  mail?: DeskMail | null;
}

export const deskUsers = (orgId: string) => adminDb.collection("organizations").doc(orgId).collection("deskUsers");

/* MiraiStack's co-founders, named by every first name their OrbitOS profile may
   use. A profile holding only the first name or only the surname matches too.
   Only ever applied in MiraiStack's own workspace (readDeskPeople): every
   workspace has a desk now, and these are common surnames. */
const FOUNDERS = [
  { first: ["masibonge", "bear"], last: "mdlalose", title: "Director of Engineering & Systems Architecture" },
  { first: ["siyanda"], last: "simelane", title: "Director of Operations" },
  { first: ["nhlanhla"], last: "ngcobo", title: "Director of Innovation & Product Strategy" },
];

/**
 * A co-founder's title, or null for anyone else. Members name themselves, so
 * only an Owner or Executive can match. It sets what is shown, never access.
 */
export function founderTitle(name: unknown, orbitRole: unknown): string | null {
  const rank = normaliseRole(orbitRole);
  if (rank !== "OWNER" && rank !== "EXECUTIVE") return null;
  const words = String(name ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const match = FOUNDERS.find((f) =>
    words.length === 1
      ? f.first.includes(words[0]) || words[0] === f.last
      : f.first.includes(words[0]) && words.includes(f.last)
  );
  return match?.title ?? null;
}

export function deskRole(orbitRole: unknown, chosen: unknown): DeskRole {
  const rank = normaliseRole(orbitRole);
  if (rank === "OWNER") return "admin";
  if (chosen === "admin" || chosen === "employee") return chosen;
  return rank === "EXECUTIVE" ? "admin" : "employee";
}

/** Everyone in the workspace, with what the desk knows about them. No credentials. */
export async function readDeskPeople(orgId: string): Promise<DeskPerson[]> {
  const home = isDeskOrg(orgId);
  const [members, extras] = await Promise.all([
    adminDb.collection("users").where("orgId", "==", orgId).get(),
    deskUsers(orgId).get(),
  ]);
  const byUid = new Map(extras.docs.map((d) => [d.id, d.data() as StoredDeskUser]));

  return members.docs
    .map((d) => {
      const member = d.data();
      const extra = byUid.get(d.id) || {};
      const rank = normaliseRole(member.role);
      const founder = home ? founderTitle(member.name, member.role) : null;
      return {
        uid: d.id,
        // The fallback matches requireCaller, which names the changes they make.
        name: (member.name as string) || "Operative",
        role: deskRole(member.role, extra.role),
        rank: RANK_LABEL[rank],
        locked: rank === "OWNER",
        title: founder ?? String(extra.title || ""),
        founder: founder !== null,
        rate: Number(extra.rate) || 0,
        flat: Number(extra.flat) || 0,
        mail: {
          user: extra.mail?.user || "",
          host: extra.mail?.host || "",
          ready: !!(extra.mail?.user && extra.mail?.pass),
        },
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** How `roles` should treat this person, given everyone in the workspace. */
export function whoIn(people: DeskPerson[], uid: string): DeskWho {
  const me = people.find((p) => p.uid === uid);
  if (!me) return { role: "employee", user: null };
  const namesakes = people.filter((p) => p.name === me.name).length;
  return { role: me.role, user: namesakes === 1 ? me.name : null };
}

export async function readDeskWho(orgId: string, uid: string): Promise<DeskWho> {
  return whoIn(await readDeskPeople(orgId), uid);
}

/** Their mailbox with its password still sealed, or null when none is connected. */
export async function readDeskMail(orgId: string, uid: string): Promise<DeskMail | null> {
  const mail = ((await deskUsers(orgId).doc(uid).get()).data() as StoredDeskUser | undefined)?.mail;
  return mail?.user && mail.pass ? { host: mail.host || "", user: mail.user, pass: mail.pass } : null;
}

/** Saves only the fields given; the rest stay as they are. */
export async function saveDeskUser(orgId: string, uid: string, fields: DeskUserFields): Promise<void> {
  const keys = Object.keys(fields);
  if (keys.length) await deskUsers(orgId).doc(uid).set(fields, { mergeFields: keys });
}
