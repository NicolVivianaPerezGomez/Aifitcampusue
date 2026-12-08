import { Notification } from "../entities/Notification";

export interface NotificationPort {

  // Crea notificación con destinatario
  create(
    notification: Omit<Notification, "id">,
    days: number[],
    userIds?: number[],
    departments?: string[],
  ): Promise<Notification>;

  // Devuelve todas las notificaciones
  findAll(): Promise<Notification[]>;

  // Busca notificación por su ID
  findById(id: number): Promise<Notification | null>;

  // Actualiza notificación y sus días
  update(
    id: number,
    notification: Partial<Omit<Notification, "id">>,
    days?: number[],
    userIds?: number[],
    departments?: string[],
  ): Promise<Notification | null>;

  // Activa o desactiva una notificación
  toggleActive(id: number): Promise<Notification | null>;

  // Obtiene las notificaciones que corresponden a un usuario
  findByUserId(userId: number): Promise<Notification[]>;
}
