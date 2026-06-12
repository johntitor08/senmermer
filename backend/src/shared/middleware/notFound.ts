import { Request, Response } from "express";
import { ErrorCodes } from "../errors/errorCodes";
import { sendError } from "../responses/sendError";

export function notFound(req: Request, res: Response): void {
  sendError(res, 404, ErrorCodes.NOT_FOUND, "İstenen kaynak bulunamadı.");
}
