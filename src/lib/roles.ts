/** Account roles. Kept free of server-only imports so client components can use it. */
export const ROLES = ["admin", "editor"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = { admin: "Admin", editor: "Editor" };
export const ROLE_HELP: Record<Role, string> = {
  admin: "Datasets and accounts",
  editor: "Upload, publish, revoke and restore datasets",
};

/** Admins can do everything editors can. */
export function hasRole(user: { role: Role }, min: Role): boolean {
  return min === "editor" || user.role === "admin";
}
