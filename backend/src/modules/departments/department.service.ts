import { Request } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ErrorCodes } from "../../shared/errors/errorCodes";
import * as auditService from "../audit/audit.service";
import * as departmentRepository from "./department.repository";
import { CreateDepartmentInput, UpdateDepartmentInput } from "./department.schemas";
import { DepartmentItem } from "./department.types";

export async function list(filters: {
  page: number;
  pageSize: number;
  search?: string;
  includeInactive: boolean;
}): Promise<{ items: DepartmentItem[]; total: number }> {
  return departmentRepository.listDepartments(filters);
}

export async function getById(id: string): Promise<DepartmentItem> {
  const department = await departmentRepository.getDepartmentById(id);
  if (!department) {
    throw AppError.notFound(ErrorCodes.DEPARTMENT_NOT_FOUND, "Departman bulunamadı.");
  }
  return department;
}

export async function create(
  input: CreateDepartmentInput,
  req: Request
): Promise<DepartmentItem> {
  if (await departmentRepository.codeExists(input.code)) {
    throw AppError.conflict(
      ErrorCodes.DEPARTMENT_CODE_EXISTS,
      "Bu departman kodu zaten kullanılıyor."
    );
  }
  if (input.parentDepartmentId) {
    await getById(input.parentDepartmentId);
  }

  const id = await departmentRepository.createDepartment({
    name: input.name,
    code: input.code,
    parentDepartmentId: input.parentDepartmentId ?? null,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "departments.create",
      entityType: "department",
      entityId: id,
      outcome: "success",
      details: { name: input.name, code: input.code },
    })
  );

  return getById(id);
}

export async function update(
  id: string,
  input: UpdateDepartmentInput,
  req: Request
): Promise<DepartmentItem> {
  const existing = await getById(id);

  if (input.code !== undefined && input.code !== existing.code) {
    if (await departmentRepository.codeExists(input.code, id)) {
      throw AppError.conflict(
        ErrorCodes.DEPARTMENT_CODE_EXISTS,
        "Bu departman kodu zaten kullanılıyor."
      );
    }
  }
  if (input.parentDepartmentId) {
    if (input.parentDepartmentId === id) {
      throw AppError.validation("Bir departman kendisinin üst departmanı olamaz.");
    }
    await getById(input.parentDepartmentId);
  }

  await departmentRepository.updateDepartment({
    id,
    name: input.name,
    code: input.code,
    parentDepartmentId: input.parentDepartmentId,
    isActive: input.isActive,
  });

  await auditService.record(
    auditService.fromRequest(req, {
      action: "departments.update",
      entityType: "department",
      entityId: id,
      outcome: "success",
      details: {
        before: { name: existing.name, code: existing.code, isActive: existing.isActive },
        after: input,
      },
    })
  );

  return getById(id);
}

/**
 * Silme fiziksel silme yerine pasifleştirme olarak uygulanır.
 * Alt departmanı veya bağlı kullanıcısı olan departman pasifleştirilemez.
 */
export async function remove(id: string, req: Request): Promise<void> {
  const existing = await getById(id);

  if (existing.childCount > 0) {
    throw AppError.conflict(
      ErrorCodes.DEPARTMENT_HAS_CHILDREN,
      "Alt departmanları olan bir departman pasifleştirilemez."
    );
  }
  if (existing.userCount > 0) {
    throw AppError.conflict(
      ErrorCodes.DEPARTMENT_HAS_USERS,
      "Bağlı kullanıcıları olan bir departman pasifleştirilemez."
    );
  }

  await departmentRepository.deactivateDepartment(id);

  await auditService.record(
    auditService.fromRequest(req, {
      action: "departments.delete",
      entityType: "department",
      entityId: id,
      outcome: "success",
      details: { name: existing.name, code: existing.code, softDelete: true },
    })
  );
}
