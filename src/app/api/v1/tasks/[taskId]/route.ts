import { NextResponse } from "next/server";

import { apiError, apiRoute } from "@/lib/api/request";
import {
  FieldError,
  optionalBoolean,
  optionalDateKey,
  optionalString,
  optionalStringArray,
} from "@/lib/api/fields";
import {
  getTask,
  isTaskStatus,
  setTaskBlocked,
  setTaskStatus,
  updateTask,
  type UpdateTaskFields,
} from "@/lib/tasks/core";

/* ------------------------------------------------------------------ */
/*  GET   /api/v1/tasks/:id — one task with its notes                  */
/*  PATCH /api/v1/tasks/:id — edit fields, move status, block/unblock  */
/*                                                                     */
/*  No DELETE. An assistant that misreads an instruction should not   */
/*  be able to lose anybody's work; deleting stays a click in the app. */
/* ------------------------------------------------------------------ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { taskId: string };

export const GET = apiRoute<Params>({ scope: "read", kind: "read", page: "projects" }, async ({ caller, params }) => {
  const result = await getTask(caller, params.taskId);
  if (!result.success) return apiError(404, result.error);
  return NextResponse.json({ task: result.task });
});

export const PATCH = apiRoute<Params>(
  { scope: "write", kind: "write", page: "projects" },
  async ({ caller, params, body }) => {
    if (!body) return apiError(400, "Send a JSON object.");
    const { taskId } = params;

    try {
      const status = body.status;
      if (status !== undefined && !isTaskStatus(status)) {
        return apiError(400, '"status" must be todo, doing, or done.');
      }
      const isBlocked = optionalBoolean(body, "isBlocked");
      const blockedReason = optionalString(body, "blockedReason", 500);

      const fields: UpdateTaskFields = {
        title: optionalString(body, "title", 200),
        description: optionalString(body, "description"),
        assignedTo: optionalStringArray(body, "assignedTo"),
        milestone: optionalString(body, "milestone", 100),
        dueDate: optionalDateKey(body, "dueDate"),
      };
      const hasFields = Object.values(fields).some((value) => value !== undefined);

      if (!hasFields && status === undefined && isBlocked === undefined) {
        return apiError(400, "Nothing to change.");
      }

      if (hasFields) {
        const result = await updateTask(caller, taskId, fields);
        if (!result.success) return apiError(400, result.error);
      }
      if (status !== undefined) {
        const result = await setTaskStatus(caller, taskId, status);
        if (!result.success) return apiError(400, result.error);
      }
      if (isBlocked !== undefined) {
        const result = await setTaskBlocked(caller, taskId, isBlocked, blockedReason);
        if (!result.success) return apiError(400, result.error);
      }

      const updated = await getTask(caller, taskId);
      if (!updated.success) return apiError(404, updated.error);
      return NextResponse.json({ task: updated.task });
    } catch (err) {
      if (err instanceof FieldError) return apiError(400, err.message);
      throw err;
    }
  }
);
