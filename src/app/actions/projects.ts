"use server";

import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { validateOwner, verifyProjectAccess, validateTierQuota } from "@/lib/auth/permissions";
import { canOpenPage } from "@/lib/access/pages";
import { pageRefusal } from "@/lib/auth/caller";
import { getServerSession } from "@/lib/auth/session";
import { logActivity } from "@/lib/telemetry";

/* ------------------------------------------------------------------ */
/*  Rename Project                                                     */
/* ------------------------------------------------------------------ */

interface RenameProjectPayload {
  projectId: string;
  newName: string;
  /** @deprecated Ignored — the caller's identity comes from the session. */
  uid?: string;
}

export async function renameProjectAction(
  payload: RenameProjectPayload
): Promise<{ success: boolean; error?: string }> {
  const { projectId, newName } = payload;

  const session = await getServerSession();
  if (!session) {
    return { success: false, error: "Your session has expired. Sign in again." };
  }
  const uid = session.uid;

  console.log("[RenameProject] Starting rename:", { projectId, uid });

  const trimmedName = newName.trim();
  if (!trimmedName) {
    return { success: false, error: "Project name cannot be empty." };
  }

  try {
    // 1. Validate user has access (OWNER or MEMBER in the same org)
    const access = await verifyProjectAccess(uid, projectId);
    if (!access.hasAccess) {
      console.error("[RenameProject] Unauthorized rename attempt:", uid);
      return { success: false, error: access.error || "Unauthorized." };
    }
    const orgId = access.orgId!;

    // 2. Read current project name for the activity log
    const projectSnap = await adminDb.collection("projects").doc(projectId).get();
    const oldName = projectSnap.data()?.name || "Unknown Project";

    // 3. Resolve actor name
    const userSnap = await adminDb.collection("users").doc(uid).get();
    const userName = userSnap.data()?.name || "System";

    // 4. Update the project document
    await adminDb.collection("projects").doc(projectId).update({
      name: trimmedName,
    });

    // 5. Log activity event
    await logActivity({
      eventType: "PROJECT_RENAMED",
      orgId,
      projectId,
      actor: { uid, name: userName },
      metadata: { projectId, oldName, newName: trimmedName },
    });

    console.log("[RenameProject] Project renamed:", { projectId, oldName, newName: trimmedName });
    return { success: true };
  } catch (error: any) {
    console.error("[RenameProject] Rename failed:", error);
    return {
      success: false,
      error: "Rename operation failed. Please try again or contact support.",
    };
  }
}

interface DeleteProjectPayload {
  projectId: string;
  /** @deprecated Ignored — the caller's identity comes from the session. */
  uid?: string;
}

export async function deleteProjectAction(
  payload: DeleteProjectPayload
): Promise<{ success: boolean; error?: string; deletedTasks?: number }> {
  const { projectId } = payload;

  const session = await getServerSession();
  if (!session) {
    return { success: false, error: "Your session has expired. Sign in again." };
  }
  const uid = session.uid;

  console.log("[DeleteProject] Starting deletion:", { projectId, uid });

  try {
    // 1. Validate the authenticated user exists and is an owner
    const authStatus = await validateOwner(uid);
    if (!authStatus.isOwner) {
      console.error("[DeleteProject] Unauthorized deletion:", uid);
      return { success: false, error: authStatus.error };
    }
    const userOrgId = authStatus.orgId;

    // 2. Validate the project exists and belongs to the user's org
    const projectSnap = await adminDb.collection("projects").doc(projectId).get();
    if (!projectSnap.exists) {
      console.error("[DeleteProject] Project not found:", projectId);
      return { success: false, error: "Project not found. It may have already been deleted." };
    }

    const projectData = projectSnap.data()!;
    if (projectData.orgId !== userOrgId) {
      console.error("[DeleteProject] Org mismatch:", {
        projectOrg: projectData.orgId,
        userOrg: userOrgId,
      });
      return { success: false, error: "Project does not belong to your workspace." };
    }
    const projectName = projectData.name || "Unknown Project";
    const userSnap = await adminDb.collection("users").doc(uid).get();
    const userName = userSnap.data()?.name || "System";

    // 2b. Log termination event (before deletion so info is still there)
    await logActivity({
      eventType: "PROJECT_TERMINATED",
      orgId: userOrgId,
      projectId,
      actor: { uid, name: userName },
      metadata: { projectId, projectName },
    });

    // 3. Find all tasks linked to this project
    const tasksSnapshot = await adminDb
      .collection("tasks")
      .where("projectId", "==", projectId)
      .get();

    console.log("[DeleteProject] Found", tasksSnapshot.size, "tasks to cascade delete");

    // 4. Cascade delete in batches (Firestore max 500 ops per batch)
    const BATCH_LIMIT = 499; // Reserve 1 slot for the project doc itself in the last batch
    const taskDocs = tasksSnapshot.docs;
    let deletedTasks = 0;

    if (taskDocs.length > 0) {
      // Process tasks in chunks
      for (let i = 0; i < taskDocs.length; i += BATCH_LIMIT) {
        const chunk = taskDocs.slice(i, i + BATCH_LIMIT);
        const batch = adminDb.batch();

        for (const taskDoc of chunk) {
          batch.delete(taskDoc.ref);
        }

        // If this is the last chunk and it has room, include the project delete
        const isLastChunk = i + BATCH_LIMIT >= taskDocs.length;
        if (isLastChunk && chunk.length < BATCH_LIMIT) {
          batch.delete(adminDb.collection("projects").doc(projectId));
        }

        await batch.commit();
        deletedTasks += chunk.length;

        console.log(
          `[DeleteProject] Batch committed: ${chunk.length} tasks deleted (total: ${deletedTasks})`
        );

        // If the project was included in the last batch, we're done
        if (isLastChunk && chunk.length < BATCH_LIMIT) {
          console.log("[DeleteProject] Project deleted in final batch");
          return { success: true, deletedTasks };
        }
      }
    }

    // 5. Delete the project document (if not already deleted in a batch above)
    await adminDb.collection("projects").doc(projectId).delete();
    console.log("[DeleteProject] Project document deleted:", projectId);

    return { success: true, deletedTasks };
  } catch (error: any) {
    console.error("[DeleteProject] Cascade deletion failed:", error);
    return {
      success: false,
      error: "Deletion cascade failed. Please try again or contact support.",
    };
  }
}

interface ArchiveProjectPayload {
  projectId: string;
  /** @deprecated Ignored — the caller's identity comes from the session. */
  uid?: string;
}

export async function archiveProjectAction(
  payload: ArchiveProjectPayload
): Promise<{ success: boolean; error?: string }> {
  const { projectId } = payload;

  const session = await getServerSession();
  if (!session) {
    return { success: false, error: "Your session has expired. Sign in again." };
  }
  const uid = session.uid;

  console.log("[ArchiveProject] Starting archive:", { projectId, uid });

  try {
    // 1. Validate the authenticated user exists and is an owner
    const authStatus = await validateOwner(uid);
    if (!authStatus.isOwner) {
      console.error("[ArchiveProject] Unauthorized archive attempt:", uid);
      return { success: false, error: authStatus.error || "Only the workspace owner can do this." };
    }
    const userOrgId = authStatus.orgId;

    // 2. Validate the project exists and belongs to the user's org
    const projectSnap = await adminDb.collection("projects").doc(projectId).get();
    if (!projectSnap.exists) {
      console.error("[ArchiveProject] Project not found:", projectId);
      return { success: false, error: "Project not found." };
    }

    const projectData = projectSnap.data()!;
    if (projectData.orgId !== userOrgId) {
      console.error("[ArchiveProject] Org mismatch:", {
        projectOrg: projectData.orgId,
        userOrg: userOrgId,
      });
      return { success: false, error: "Project does not belong to your workspace." };
    }

    const projectName = projectData.name || "Unknown Project";

    if (projectData.archived) {
      return { success: false, error: "Project is already archived." };
    }

    const userSnap = await adminDb.collection("users").doc(uid).get();
    const userName = userSnap.data()?.name || "System";

    // 3. Set archived flag on the project document
    await adminDb.collection("projects").doc(projectId).update({
      archived: true,
      archivedAt: new Date(),
      archivedBy: uid,
    });

    // 4. Log archive event
    await logActivity({
      eventType: "PROJECT_ARCHIVED",
      orgId: userOrgId,
      projectId,
      actor: { uid, name: userName },
      metadata: { projectId, projectName },
    });

    console.log("[ArchiveProject] Project archived:", projectId);
    return { success: true };
  } catch (error: any) {
    console.error("[ArchiveProject] Archive failed:", error);
    return {
      success: false,
      error: "Archive operation failed. Please try again or contact support.",
    };
  }
}

/* ------------------------------------------------------------------ */
/*  Restore Project                                                    */
/* ------------------------------------------------------------------ */

export async function unarchiveProjectAction(
  payload: ArchiveProjectPayload
): Promise<{ success: boolean; error?: string }> {
  const { projectId } = payload;

  const session = await getServerSession();
  if (!session) {
    return { success: false, error: "Your session has expired. Sign in again." };
  }
  const uid = session.uid;

  console.log("[UnarchiveProject] Starting restore:", { projectId, uid });

  try {
    const authStatus = await validateOwner(uid, undefined, projectId);
    if (!authStatus.isOwner) {
      console.error("[UnarchiveProject] Unauthorized restore attempt:", uid);
      return { success: false, error: authStatus.error || "Only the workspace owner can do this." };
    }
    const userOrgId = authStatus.orgId;

    const projectSnap = await adminDb.collection("projects").doc(projectId).get();
    const projectData = projectSnap.data()!;
    const projectName = projectData.name || "Unknown Project";

    if (!projectData.archived) {
      // Already active — nothing to undo, and reporting failure would surface
      // an error for a state the caller already wanted.
      return { success: true };
    }

    // Archived projects sit outside the plan's project count, so a restore
    // takes a slot the same way a create does. Without this, archive, create
    // and restore would get round the limit.
    const quota = await validateTierQuota(userOrgId!, "projects");
    if (!quota.allowed) {
      return { success: false, error: quota.error || "Project limit reached." };
    }

    const userSnap = await adminDb.collection("users").doc(uid).get();
    const userName = userSnap.data()?.name || "System";

    await adminDb.collection("projects").doc(projectId).update({
      archived: false,
      archivedAt: FieldValue.delete(),
      archivedBy: FieldValue.delete(),
    });

    await logActivity({
      eventType: "PROJECT_RESTORED",
      orgId: userOrgId,
      projectId,
      actor: { uid, name: userName },
      metadata: { projectId, projectName },
    });

    console.log("[UnarchiveProject] Project restored:", projectId);
    return { success: true };
  } catch (error: any) {
    console.error("[UnarchiveProject] Restore failed:", error);
    return {
      success: false,
      error: "Restore operation failed. Please try again or contact support.",
    };
  }
}

interface UpdateProjectPriorityPayload {
  /** @deprecated Ignored — the caller's identity comes from the session. */
  uid?: string;
  priorities: Array<{ projectId: string; priority: number }>;
}

export async function updateProjectPriorityAction(
  payload: UpdateProjectPriorityPayload
): Promise<{ success: boolean; error?: string }> {
  const { priorities } = payload;

  const session = await getServerSession();
  if (!session) {
    return { success: false, error: "Your session has expired. Sign in again." };
  }
  const uid = session.uid;

  console.log("[UpdateProjectPriority] Starting priority update:", { uid, count: priorities.length });

  try {
    // 1. Validate the authenticated user exists and is an owner
    const authStatus = await validateOwner(uid);
    if (!authStatus.isOwner) {
      console.error("[UpdateProjectPriority] Unauthorized priority update:", uid);
      return { success: false, error: authStatus.error || "Only the workspace owner can do this." };
    }
    const userOrgId = authStatus.orgId;

    // 2. Validate all projects exist and belong to the user's org
    const projectRefs = priorities.map(p =>
      adminDb.collection("projects").doc(p.projectId)
    );
    const projectSnaps = await Promise.all(projectRefs.map(ref => ref.get()));

    for (let i = 0; i < projectSnaps.length; i++) {
      const snap = projectSnaps[i];
      if (!snap.exists) {
        console.error("[UpdateProjectPriority] Project not found:", priorities[i].projectId);
        return { success: false, error: `Project ${priorities[i].projectId} not found.` };
      }
      if (snap.data()?.orgId !== userOrgId) {
        console.error("[UpdateProjectPriority] Org mismatch for project:", priorities[i].projectId);
        return { success: false, error: "One or more projects do not belong to your workspace." };
      }
    }

    // 3. Batch update all priorities atomically
    const batch = adminDb.batch();
    for (const { projectId, priority } of priorities) {
      const ref = adminDb.collection("projects").doc(projectId);
      batch.update(ref, { priority });
    }
    await batch.commit();

    console.log("[UpdateProjectPriority] Priorities updated successfully:", priorities.length, "projects");
    return { success: true };
  } catch (error: any) {
    console.error("[UpdateProjectPriority] Priority update failed:", error);
    return {
      success: false,
      error: "Priority update failed. Please try again or contact support.",
    };
  }
}

/* ------------------------------------------------------------------ */
/*  Update Project Description                                         */
/* ------------------------------------------------------------------ */

interface UpdateProjectDescriptionPayload {
  projectId: string;
  description: string;
  /** @deprecated Ignored — the caller's identity comes from the session. */
  uid?: string;
}

export async function updateProjectDescriptionAction(
  payload: UpdateProjectDescriptionPayload
): Promise<{ success: boolean; error?: string }> {
  const { projectId, description } = payload;

  const session = await getServerSession();
  if (!session) {
    return { success: false, error: "Your session has expired. Sign in again." };
  }
  const uid = session.uid;

  console.log("[UpdateProjectDescription] Starting update:", { projectId, uid });

  const trimmed = description.trim();
  if (trimmed.length > 500) {
    return { success: false, error: "Description cannot exceed 500 characters." };
  }

  try {
    // 1. Validate user has access (OWNER or MEMBER in the same org)
    const access = await verifyProjectAccess(uid, projectId);
    if (!access.hasAccess) {
      console.error("[UpdateProjectDescription] Unauthorized attempt:", uid);
      return { success: false, error: access.error || "Unauthorized." };
    }
    const orgId = access.orgId!;

    // 2. Resolve actor name
    const userSnap = await adminDb.collection("users").doc(uid).get();
    const userName = userSnap.data()?.name || "System";

    // 3. Update the project document
    await adminDb.collection("projects").doc(projectId).update({
      description: trimmed,
    });

    // 4. Log activity event
    await logActivity({
      eventType: "PROJECT_DESCRIPTION_UPDATED",
      orgId,
      projectId,
      actor: { uid, name: userName },
      metadata: { projectId },
    });

    console.log("[UpdateProjectDescription] Description updated:", { projectId });
    return { success: true };
  } catch (error: any) {
    console.error("[UpdateProjectDescription] Update failed:", error);
    return {
      success: false,
      error: "Description update failed. Please try again or contact support.",
    };
  }
}

/* ------------------------------------------------------------------ */
/*  Create Project (Server-Side with Tier Quota Enforcement)           */
/* ------------------------------------------------------------------ */

import { Timestamp as AdminTimestamp } from "firebase-admin/firestore";

interface CreateProjectPayload {
  name: string;
  description?: string;
  /** @deprecated Ignored — the workspace comes from the caller's session. */
  orgId?: string;
  /** @deprecated Ignored — the caller's identity comes from the session. */
  uid?: string;
}

export async function createProjectAction(
  payload: CreateProjectPayload
): Promise<{ success: boolean; projectId?: string; error?: string }> {
  const { name, description } = payload;

  const session = await getServerSession();
  if (!session) {
    return { success: false, error: "Your session has expired. Sign in again." };
  }
  const uid = session.uid;

  const trimmedName = name.trim();
  if (!trimmedName) {
    return { success: false, error: "Project name cannot be empty." };
  }

  try {
    /* 1. The workspace is the caller's own. It used to come from the
       payload and be compared against the claimed uid's record, which
       any signed-in user satisfied by naming a member of the workspace
       they wanted to create a project in. */
    const userSnap = await adminDb.collection("users").doc(uid).get();
    if (!userSnap.exists) {
      return { success: false, error: "User not found." };
    }
    const userData = userSnap.data()!;
    const orgId = userData.orgId as string | undefined;
    if (!orgId) {
      return { success: false, error: "User is not assigned to a workspace." };
    }
    if (!canOpenPage(userData, "projects")) {
      return { success: false, error: pageRefusal("projects") };
    }

    // 2. Enforce tier quota for projects
    const quota = await validateTierQuota(orgId, "projects");
    if (!quota.allowed) {
      console.warn("[CreateProject] Quota exceeded:", { orgId, uid, ...quota });
      return { success: false, error: quota.error || "Project limit reached." };
    }

    // 3. Create the project document via Admin SDK
    const now = AdminTimestamp.now();
    const projectRef = await adminDb.collection("projects").add({
      name: trimmedName,
      orgId,
      ownerId: uid,
      createdBy: uid,
      createdAt: now,
      ...(description?.trim() && { description: description.trim() }),
    });

    // 4. Log activity
    const userName = userData.name || "System";
    await logActivity({
      eventType: "PROJECT_INITIALIZED" as any,
      orgId,
      projectId: projectRef.id,
      actor: { uid, name: userName },
      metadata: { projectId: projectRef.id, projectName: trimmedName },
    });

    console.log("[CreateProject] Project created:", { projectId: projectRef.id, uid });
    return { success: true, projectId: projectRef.id };
  } catch (error: any) {
    console.error("[CreateProject] Creation failed:", error);
    return {
      success: false,
      error: "Project creation failed. Please try again or contact support.",
    };
  }
}
