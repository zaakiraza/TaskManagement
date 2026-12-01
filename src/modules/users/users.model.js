export function toPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    verified: Boolean(row.verified_at),
    createdAt: row.created_at,
  };
}
