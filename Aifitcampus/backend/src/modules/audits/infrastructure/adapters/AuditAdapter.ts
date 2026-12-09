import { Repository } from "typeorm";
import { AppDataSource } from "../../../../shared/config/data-base";
import { AuditModel } from "../persistence/AuditModel";
import { AuditPort, AuditFilter } from "../../domain/ports/AuditPort";
import { Audit } from "../../domain/entities/Audit";
import { ACCOUNT_STATUS } from "../../../users/domain/entities/User";

export class AuditAdapter implements AuditPort {
  private repo: Repository<AuditModel>;

  constructor() {
    this.repo = AppDataSource.getRepository(AuditModel);
  }

  private toDomain(model: AuditModel): Audit {
    const nombreUsuario = model.user
      ? [model.user.firstName, model.user.lastName].filter(Boolean).join(" ").trim()
      : "";
    return {
      id: model.id,
      userId: model.user?.id ?? null,
      userName: nombreUsuario || null,
      userDepartment: model.user?.department ?? null,
      action: model.action,
      entity: model.entity,
      description: model.description,
      createdAt: model.createdAt,
    };
  }

  async register(entry: Omit<Audit, "id" | "createdAt" | "userName" | "userDepartment">): Promise<void> {
    await this.repo.insert({
      ...(entry.userId !== null ? { user: { id: entry.userId } } : {}),
      action: entry.action,
      entity: entry.entity,
      description: entry.description,
    });
  }

  async findAll(filter: AuditFilter): Promise<Audit[]> {
    const qb = this.repo.createQueryBuilder("a").leftJoinAndSelect("a.user", "u");

    if (filter.userId) qb.andWhere("u.id = :userId", { userId: filter.userId });
    if (filter.userActive !== undefined) {
      qb.andWhere("u.status_id = :status", {
        status: filter.userActive ? ACCOUNT_STATUS.ACTIVE : ACCOUNT_STATUS.INACTIVE,
      });
    }
    // ILIKE sin comodines = igualdad sin importar mayúsculas.
    if (filter.department) qb.andWhere("u.department ILIKE :department", { department: filter.department });
    if (filter.entity) qb.andWhere("a.entity = :entity", { entity: filter.entity });
    if (filter.action) qb.andWhere("a.action = :action", { action: filter.action });

    qb.orderBy("a.createdAt", "DESC");

    if (filter.limit) qb.take(filter.limit);
    if (filter.offset) qb.skip(filter.offset);

    const found = await qb.getMany();
    return found.map((m) => this.toDomain(m));
  }

  async findById(id: number): Promise<Audit | null> {
    const found = await this.repo.findOne({
      where: { id },
      relations: ["user"],
    });
    return found ? this.toDomain(found) : null;
  }
}
