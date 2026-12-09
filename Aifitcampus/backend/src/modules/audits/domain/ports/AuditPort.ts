import { Audit } from "../entities/Audit";

export interface AuditFilter {
  userId?: number;
  /** true = solo usuarios activos, false = solo inactivos. */
  userActive?: boolean;
  /** Solo registros de usuarios cuyo departamento (users.department) coincide. */
  department?: string;
  entity?: string;
  action?: string;
  limit?: number;
  offset?: number;
}

export interface AuditPort {
  register(entry: Omit<Audit, "id" | "createdAt" | "userName" | "userDepartment">): Promise<void>;
  findAll(filter: AuditFilter): Promise<Audit[]>;
  findById(id: number): Promise<Audit | null>;
}
