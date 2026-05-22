import type { RequestHandler } from "express";

const rawAdminEmails = process.env["ADMIN_EMAILS"] ?? "";

function getAdminEmails(): string[] {
  return rawAdminEmails
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const requireAdmin: RequestHandler = (req, res, next) => {
  const email = req.userEmail?.toLowerCase();
  const admins = getAdminEmails();

  if (!email || admins.length === 0 || !admins.includes(email)) {
    res.status(403).json({ error: "Forbidden: admin access required" });
    return;
  }
  next();
};
