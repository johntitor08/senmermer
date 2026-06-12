import { CurrentUser } from "../../modules/auth/auth.types";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      currentUser?: CurrentUser;
    }
  }
}

export {};
