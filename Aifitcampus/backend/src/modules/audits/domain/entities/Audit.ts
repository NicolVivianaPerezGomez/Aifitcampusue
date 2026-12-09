// Entidad de dominio: TypeScript puro, no depende de frameworks.
// El mapeo a la tabla `audits` está en infrastructure/persistence/AuditModel.ts

export interface Audit {
  id: number;
  userId: number | null;
  /** Nombre del usuario ("Nombre Apellido"), para mostrarlo en vez del id. */
  userName: string | null;
  /** Departamento del usuario (users.department), para filtrar/mostrar en auditoría. */
  userDepartment: string | null;
  action: string;
  entity: string;
  description: string | null;
  createdAt: Date | null;
}