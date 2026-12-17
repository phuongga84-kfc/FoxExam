import type { Request, Response, RequestHandler } from "express";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function need<T>(
  value: T,
  status = 404,
  message = "Không tìm thấy dữ liệu",
): NonNullable<T> {
  if (!value) throw new HttpError(status, message);
  return value;
}
export type Actor = {
  consentRequired?: boolean;
  id: string;
  role: string;
  name: string;
  sid: string;
};
declare global {
  namespace Express {
    interface Request {
      actor?: Actor;
    }
  }
}
export const action =
  (
    handler: (req: Request, res: Response) => Promise<unknown>,
  ): RequestHandler =>
  async (req, res) => {
    const data = await handler(req, res);
    if (!res.headersSent) res.json(data);
  };
export const actor = (req: Request) =>
  need(req.actor, 401, "Vui lòng đăng nhập");
