// Conectar la lógica de notificaciones con la base de datos

import { Repository } from "typeorm";
import { AppDataSource } from "../../../../shared/config/data-base";
import { NotificationModel } from "../persistence/NotificationModel";
import { NotificationDayModel } from "../persistence/NotificationDayModel";
import { UserNotificationModel } from "../persistence/UserNotificationModel";
import { DepartmentNotificationModel } from "../persistence/DepartmentNotificationModel";
import { NotificationPort } from "../../domain/ports/NotificationPort";
import { Notification } from "../../domain/entities/Notification";

// Creación de la clase
export class NotificationAdapter implements NotificationPort {

  // Obtener repositorios, get permite obtenerlos como propiedad
  private get notificationRepo(): Repository<NotificationModel> {
    // Se obtiene desde TypeORM (herramienta para trabajar con la base de datos usando código)
    return AppDataSource.getRepository(NotificationModel);
  }

  private get dayRepo(): Repository<NotificationDayModel> {
    return AppDataSource.getRepository(NotificationDayModel);
  }

  private get userNotificationRepo(): Repository<UserNotificationModel> {
    return AppDataSource.getRepository(UserNotificationModel);
  }

  private get departmentNotificationRepo(): Repository<DepartmentNotificationModel> {
    return AppDataSource.getRepository(DepartmentNotificationModel);
  }

  // 1. Método para convertir los datos
  private toDomain(
    // Recibe la notificación de la BD
    model: NotificationModel,
    days: number[],
  ): Notification { // Devuelve notificación del dominio
    return {
      id: model.id,
      name: model.name,
      description: model.description,
      routineId: model.routineId,
      notificationTime: model.notificationTime,
      reminder: model.reminder,
      reminderMinutes: model.reminderMinutes,
      isActive: model.isActive,
      notificationScope: model.notificationScope as "GENERAL" | "DEPARTMENT" | "INDIVIDUAL",
      days: days,
    };
  }

  // 2. Método para crear
  async create(
    notification: Omit<Notification, "id">,
    days: number[],
    userIds: number[] = [],
    departments: string[] = [],
  ): Promise<Notification> { // Al terminar devuelve la notificación

    // Se obtiene el tipo de destinatario de la notificación
    const scope = notification.notificationScope;

    // Verifica que se hayan enviado los destinatarios necesarios
    if (scope === "INDIVIDUAL" && userIds.length === 0) {
      throw new Error("Debe seleccionar al menos un usuario para una notificación individual.");
    }

    if (scope === "DEPARTMENT" && departments.length === 0) {
      throw new Error("Debe seleccionar al menos un departamento para una n.");
    }

    // Entidad vacía
    const entity = new NotificationModel();

    // Se asignan los datos uno por uno
    entity.name = notification.name; // Copia el nombre recibido de la entidad
    entity.description = notification.description ?? null;
    entity.routineId = notification.routineId ?? null;
    entity.notificationTime = notification.notificationTime; // Hora
    entity.reminder = notification.reminder ?? false; // Recordatorio
    entity.reminderMinutes = notification.reminderMinutes ?? null; // Minutos del recordatorio
    entity.isActive = notification.isActive ?? true; // Si no viene el valor, por defecto queda activa
    entity.notificationScope = scope; // Tipo de destinatario

    // Registra fecha actual de creación usando la fecha local del equipo
    const currentDate = new Date();

    const year = currentDate.getFullYear();
    const month = String(currentDate.getMonth() + 1).padStart(2, "0");
    const day = String(currentDate.getDate()).padStart(2, "0");

    entity.notificationDate = `${year}-${month}-${day}`;

    // Guarda la notificación (saved, resultado que se guarda en la BD)
    const saved = await this.notificationRepo.save(entity);

    // Guarda los días
    for (const day of days) {
      // Crea un objeto vacío para representar el día que se va guardando
      const dayEntity = new NotificationDayModel();

      // Indica a qué notificación pertenece ese día
      dayEntity.notificationId = saved.id;

      // Guarda qué día de la semana es
      dayEntity.dayOfWeek = day;

      // Guarda el día en la BD
      await this.dayRepo.save(dayEntity);
    }

    // Si la notificación es individual, asigna los usuarios seleccionados
    if (scope === "INDIVIDUAL") {
      for (const userId of userIds) {
        const userNotification = new UserNotificationModel();
        userNotification.userId = userId;
        userNotification.notificationId = saved.id;
        await this.userNotificationRepo.save(userNotification);
      }
    }

    // Si la notificación es por departamento, asigna los departamentos seleccionados
    if (scope === "DEPARTMENT") {
      for (const department of departments) {
        const departmentNotification = new DepartmentNotificationModel();
        departmentNotification.department = department;
        departmentNotification.notificationId = saved.id;
        await this.departmentNotificationRepo.save(departmentNotification);
      }
    }

    // Convierte toDomain en el formato de notificación
    return this.toDomain(saved, days);
  }

  // 3. Método para listar todas las notificaciones
  async findAll(): Promise<Notification[]> {
    // Busca todas las notificaciones en la base de datos
    const notifications = await this.notificationRepo.find();

    // Crea una lista vacía donde se guardarán las notificaciones
    const result: Notification[] = [];

    // Recorre todas las notificaciones encontradas
    for (const notification of notifications) {

      // Busca los días que pertenecen a cada notificación
      const dayRows = await this.dayRepo.find({
        where: { notificationId: notification.id },
      });

      // Obtiene solamente el número del día de cada registro
      const days = dayRows.map((day) => day.dayOfWeek);

      // Convierte la notificación al formato del dominio y la agrega a la lista
      result.push(this.toDomain(notification, days));
    }

    return result; // Devuelve la lista de todas las notificaciones
  }

  // 4. Método para buscar una notificación por su ID
  async findById(id: number): Promise<Notification | null> {

    // Busca la notificación por su ID
    const notification = await this.notificationRepo.findOneBy({ id });

    // Si no existe la notificación, devuelve null
    if (!notification) {
      return null;
    }

    // Busca los días que pertenecen a esa notificación
    const dayRows = await this.dayRepo.find({
      where: { notificationId: id },
    });

    // Obtiene solamente los números de los días
    const days = dayRows.map((day) => day.dayOfWeek);

    // Convierte la notificación al formato del dominio y devuelve la notificación
    return this.toDomain(notification, days);
  }

  // 5. Método para actualizar
  async update(
    id: number,
    notification: Partial<Omit<Notification, "id">>,
    days?: number[],
    userIds?: number[],
    departments?: string[],
  ): Promise<Notification | null> {

    // Busca la notificación que se quiere actualizar
    const entity = await this.notificationRepo.findOneBy({ id });

    // Si no existe, devuelve null
    if (!entity) {
      return null;
    }

    // Actualiza solamente el nombre si fue enviado
    if (notification.name !== undefined) {
      entity.name = notification.name;
    }

    if (notification.description !== undefined) {
      entity.description = notification.description;
    }

    if (notification.routineId !== undefined) {
      entity.routineId = notification.routineId;
    }

    if (notification.notificationTime !== undefined) {
      entity.notificationTime = notification.notificationTime;
    }

    if (notification.reminder !== undefined) {
      entity.reminder = notification.reminder;
    }

    if (notification.reminderMinutes !== undefined) {
      entity.reminderMinutes = notification.reminderMinutes;
    }

    if (notification.isActive !== undefined) {
      entity.isActive = notification.isActive;
    }

    // Determina si se modificó el tipo de destinatario
    const scopeChanged =
      notification.notificationScope !== undefined &&
      notification.notificationScope !== entity.notificationScope;

    // Obtiene el tipo de destinatario actual o el nuevo
    const scope = notification.notificationScope ?? entity.notificationScope;

    // Verifica que las notificaciones individuales tengan al menos un usuario
    if (
      scope === "INDIVIDUAL" &&
      (scopeChanged || userIds !== undefined) &&
      (!userIds || userIds.length === 0)
    ) {
      throw new Error("Debe seleccionar al menos un usuario para una notificación individual.");
    }

    // Verifica que las notificaciones por departamento tengan al menos un departamento
    if (
      scope === "DEPARTMENT" &&
      (scopeChanged || departments !== undefined) &&
      (!departments || departments.length === 0)
    ) {
      throw new Error("Debe seleccionar al menos un departamento para una notificación por departamento.");
    }

    // Actualiza el tipo de destinatario
    entity.notificationScope = scope;

    // Guarda los cambios de la notificación
    const updated = await this.notificationRepo.save(entity);

    // Si se enviaron días, se actualizan los días anteriores
    if (days !== undefined) {

      // Elimina los días anteriores de esa notificación
      await this.dayRepo.delete({ notificationId: id });

      // Recorre los nuevos días
      for (const day of days) {

        // Crea un objeto para guardar el nuevo día
        const dayEntity = new NotificationDayModel();

        // Relaciona el día con la notificación
        dayEntity.notificationId = id;

        // Guarda el número del día
        dayEntity.dayOfWeek = day;

        // Guarda el día en la base de datos
        await this.dayRepo.save(dayEntity);
      }
    }

    // Si cambia el tipo de destinatario, elimina las asignaciones anteriores
    if (scopeChanged) {
      await this.userNotificationRepo.delete({ notificationId: id });
      await this.departmentNotificationRepo.delete({ notificationId: id });

      // Si el nuevo tipo es individual, guarda los usuarios seleccionados
      if (scope === "INDIVIDUAL") {
        for (const userId of userIds ?? []) {
          const userNotification = new UserNotificationModel();
          userNotification.userId = userId;
          userNotification.notificationId = id;
          await this.userNotificationRepo.save(userNotification);
        }
      }

      // Si el nuevo tipo es por departamento, guarda los departamentos seleccionados
      if (scope === "DEPARTMENT") {
        for (const department of departments ?? []) {
          const departmentNotification = new DepartmentNotificationModel();
          departmentNotification.department = department;
          departmentNotification.notificationId = id;
          await this.departmentNotificationRepo.save(departmentNotification);
        }
      }
    } else {

      // Si continúa siendo individual y se enviaron usuarios, actualiza sus asignaciones
      if (scope === "INDIVIDUAL" && userIds !== undefined) {
        await this.userNotificationRepo.delete({ notificationId: id });

        for (const userId of userIds) {
          const userNotification = new UserNotificationModel();
          userNotification.userId = userId;
          userNotification.notificationId = id;
          await this.userNotificationRepo.save(userNotification);
        }
      }

      // Si continúa siendo por departamento y se enviaron departamentos, actualiza sus asignaciones
      if (scope === "DEPARTMENT" && departments !== undefined) {
        await this.departmentNotificationRepo.delete({ notificationId: id });

        for (const department of departments) {
          const departmentNotification = new DepartmentNotificationModel();
          departmentNotification.department = department;
          departmentNotification.notificationId = id;
          await this.departmentNotificationRepo.save(departmentNotification);
        }
      }
    }

    // Busca nuevamente la notificación para devolverla actualizada
    return this.findById(id);
  }

  // 6. Método para activar o desactivar una notificación
  async toggleActive(id: number): Promise<Notification | null> {

    // Busca la notificación por su ID
    const notification = await this.notificationRepo.findOneBy({ id });

    // Si no existe, devuelve null
    if (!notification) {
      return null;
    }

    // Cambia el estado: true pasa a false y false pasa a true
    notification.isActive = !notification.isActive;

    // Guarda el nuevo estado en la base de datos
    const updated = await this.notificationRepo.save(notification);

    // Busca los días de la notificación
    const dayRows = await this.dayRepo.find({
      where: { notificationId: id },
    });

    // Obtiene los números de los días
    const days = dayRows.map((day) => day.dayOfWeek);

    // Convierte y devuelve la notificación actualizada
    return this.toDomain(updated, days);
  }

  // 7. Método para obtener las notificaciones de un usuario
  async findByUserId(userId: number): Promise<Notification[]> {

    // Busca las notificaciones activas que corresponden al usuario
    const notifications = await this.notificationRepo
      .createQueryBuilder("n")
      .where("n.is_active = :isActive", { isActive: true })
      .andWhere(
        `(
          -- Las notificaciones generales llegan a todos los usuarios
          n.notification_scope = 'GENERAL'

          -- Las notificaciones individuales llegan a los usuarios asignados
          OR (
            n.notification_scope = 'INDIVIDUAL'
            AND EXISTS (
              SELECT 1
              FROM user_notifications un
              WHERE un.notification_id = n.id
              AND un.user_id = :userId
            )
          )

          -- Las notificaciones por departamento llegan a los usuarios
          -- cuyo departamento coincide con el destinatario registrado
          OR (
            n.notification_scope = 'DEPARTMENT'
            AND EXISTS (
              SELECT 1
              FROM department_notifications dn
              INNER JOIN users u ON u.department = dn.department
              WHERE dn.notification_id = n.id
              AND u.id = :userId
            )
          )
        )`,
        { userId },
      )
      .orderBy("n.id", "ASC")
      .getMany();

    // Crea una lista vacía para guardar los resultados
    const result: Notification[] = [];

    // Recorre las notificaciones encontradas
    for (const notification of notifications) {

      // Busca los días de cada notificación
      const dayRows = await this.dayRepo.find({
        where: { notificationId: notification.id },
      });

      // Obtiene solamente los números de los días
      const days = dayRows.map((day) => day.dayOfWeek);

      // Convierte la notificación al formato del dominio y la agrega a la lista
      result.push(this.toDomain(notification, days));
    }

    // Devuelve las notificaciones del usuario
    return result;
  }
}
