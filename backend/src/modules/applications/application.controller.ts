import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { buildPaginationMeta } from "../../shared/utils/pagination";
import {
  accessRolesSchema,
  accessUsersSchema,
  applicationListQuerySchema,
  createApplicationSchema,
  overridesSchema,
  scopePermissionsSchema,
  updateApplicationSchema,
} from "./application.schemas";
import * as applicationService from "./application.service";

const idParam = z.string().uuid();

function actorOf(req: Request) {
  if (!req.currentUser) {
    throw AppError.unauthorized(ErrorCodes.AUTH_REQUIRED, "Kimlik doğrulaması gereklidir.");
  }
  return req.currentUser;
}

/**
 * applications.read permissionı olan yönetici tüm uygulamaları yönetim
 * detaylarıyla görür. Normal kullanıcı yalnız erişebildiği aktif
 * uygulamaları sınırlı alanlarla görür.
 */
export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = actorOf(req);
    if (actor.permissions.includes("applications.read")) {
      const query = applicationListQuerySchema.parse(req.query);
      const { items, total } = await applicationService.listForAdmin(query);
      sendSuccess(res, { mode: "admin", applications: items }, {
        pagination: buildPaginationMeta(query.page, query.pageSize, total),
      });
      return;
    }
    const items = await applicationService.listForUser(actor.userId);
    sendSuccess(res, { mode: "user", applications: items });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    sendSuccess(res, await applicationService.getById(id));
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createApplicationSchema.parse(req.body);
    sendSuccess(res, await applicationService.create(input, actorOf(req), req), {
      statusCode: 201,
    });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = updateApplicationSchema.parse(req.body);
    sendSuccess(res, await applicationService.update(id, input, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    await applicationService.remove(id, actorOf(req), req);
    sendSuccess(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function setRoleAccess(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = accessRolesSchema.parse(req.body);
    sendSuccess(res, await applicationService.setRoleAccess(id, input, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}

export async function setUserAccess(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = accessUsersSchema.parse(req.body);
    sendSuccess(res, await applicationService.setUserAccess(id, input, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}

export async function setScopeGrants(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = scopePermissionsSchema.parse(req.body);
    sendSuccess(res, await applicationService.setScopeGrants(id, input, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}

export async function setOverrides(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    const input = overridesSchema.parse(req.body);
    sendSuccess(res, await applicationService.setOverrides(id, input, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}

export async function launch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = idParam.parse(req.params.id);
    sendSuccess(res, await applicationService.launch(id, actorOf(req), req));
  } catch (err) {
    next(err);
  }
}
