// Contiene la lógica para hacer las operaciones del CRUD
import { Notification } from "../domain/entities/Notification"; // Representación de cómo es una notificación
import { NotificationPort } from "../domain/ports/NotificationPort"; // Define qué operaciones se pueden hacer

// Creación de la clase
export class NotificationService {
  // Constructor de la clase
  constructor(
    // NotificationPort debe cumplir con lo definido en NotificationPort.
    // readonly indica que el valor no cambia después de ser asignado
    private readonly notificationPort: NotificationPort,
  ) {}

  // 1. Método crear notificación (async: asíncrona)
  async create(
    // Recibo los datos de la notificación
    notification: Omit<Notification, "id" | "days">,
    days: number[],
    userIds: number[] = [],
    departments: string[] = [],
  ): Promise<Notification> { // Devolverá una notificación cuando termine

    console.log("Notificación creada:", notification);
    console.log("Días seleccionados:", days);
    console.log("Usuarios asignados:", userIds);
    console.log("Departamentos asignados:", departments);

    // Espera que notificationPort cree la notificación
    return await this.notificationPort.create(
      {
        // Operador Spread: copia los datos de la notificación
        ...notification,
        days: [],
      },
      // Se pasan aparte los días que recibimos en el método
      days,
      // Se envían los usuarios seleccionados para notificaciones INDIVIDUAL
      userIds,
      // Se envían los departamentos seleccionados para notificaciones DEPARTMENT
      departments,
    );
  }

  // 2. Método para obtener todas las notificaciones (GET)
  async findAll(): Promise<Notification[]> {
    // Se pide al repositorio todas las notificaciones
    return await this.notificationPort.findAll();
  }

  // 3. Método para consultar una notificación por su ID (GET)
  async findById(id: number): Promise<Notification | null> {
    return await this.notificationPort.findById(id);
  }

  // 4. Método actualizar, Partial: permite modificar algunos campos
  async update(
    id: number,
    notification: Partial<Omit<Notification, "id" | "days">>,
    days?: number[],
    userIds?: number[],
    departments?: string[],
  ): Promise<Notification | null> {

    return await this.notificationPort.update(
      id, // Indica qué notificación actualizar
      {
        // Operador Spread: copia los datos que queremos modificar
        ...notification,
        days: [],
      },
      days, // Días que se desean actualizar
      userIds, // Usuarios asignados a la notificación
      departments, // Departamentos asignados a la notificación
    );
  }

  // 5. Método de estado: activa o desactiva una notificación
  async toggleActive(id: number): Promise<Notification | null> {
    return await this.notificationPort.toggleActive(id);
  }

  // 6. Método para buscar las notificaciones que corresponden a un usuario específico
  async findByUserId(userId: number): Promise<Notification[]> {
    return await this.notificationPort.findByUserId(userId); // Busca las notificaciones del usuario
  }
}
