"use client";

import { signOut as firebaseSignOut } from "firebase/auth";
import { clearIndexedDbPersistence, terminate } from "firebase/firestore";
import { auth, db } from "./client";
import { clearSession } from "./auth";

/** Each step gets this long. A step that hangs must not hang the reset. */
const STEP_TIMEOUT_MS = 4_000;

function withTimeout(work: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, STEP_TIMEOUT_MS);
    work
      .catch((err) => console.error("[resetLocalSession] step failed:", err))
      .finally(() => {
        clearTimeout(timer);
        resolve();
      });
  });
}

/**
 * Wipes everything this browser holds for OrbitOS and starts again at /login.
 *
 * For a loader that never ends. Firestore keeps an offline copy of the
 * workspace in IndexedDB, and when that copy goes bad in one browser every
 * read stalls there, with no error, while the same account loads fine on a
 * phone. The only cure used to be digging through browser settings to delete
 * the site's data. This does it from inside the app.
 *
 * Order matters: the cookie and the Firebase sign-in go first, so the next
 * page cannot bounce back here; Firestore must be terminated before its cache
 * can be cleared. Every step is best effort and time-boxed, because the thing
 * being reset may be the thing that is stuck. A full page load at the end
 * brings up fresh Firebase instances, since `terminate` leaves this one dead.
 */
export async function resetLocalSession(): Promise<void> {
  await withTimeout(clearSession());
  await withTimeout(firebaseSignOut(auth));
  await withTimeout(terminate(db).then(() => clearIndexedDbPersistence(db)));

  // Belt and braces: if the cache clear above hung, delete Firestore's
  // databases directly. `indexedDB.databases()` is missing in some browsers.
  if (typeof indexedDB !== "undefined" && "databases" in indexedDB) {
    await withTimeout(
      indexedDB.databases().then((dbs) =>
        Promise.all(
          dbs
            .map((d) => d.name)
            .filter((name): name is string => !!name && name.startsWith("firestore/"))
            .map(
              (name) =>
                new Promise<void>((resolve) => {
                  const req = indexedDB.deleteDatabase(name);
                  req.onsuccess = req.onerror = req.onblocked = () => resolve();
                })
            )
        )
      )
    );
  }

  window.location.replace("/login");
}
