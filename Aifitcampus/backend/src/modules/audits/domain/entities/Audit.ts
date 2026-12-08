// Entidad de dominio: TypeScript puro, no depende de frameworks.
// El mapeo a la tabla `audits` está en infrastructure/persistence/AuditModel.ts

export interface Audit {
  id: number;
  userId: number | null;
  action: string;
  entity: string;
  description: string | null;
  createdAt: Date | null;
}