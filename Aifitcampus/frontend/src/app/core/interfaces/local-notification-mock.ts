
//Interface de notifiaciones como vienen del backend
export interface BackendNotification {
  id: number; // ID único de la tabla notifications
  name: string; // Título de la notificación (varchar 150)
  description: string; // Cuerpo o mensaje de la notificación (text)
  routine_id: number; // ID de la rutina asociada
  notification_time: string; // Hora en formato string desde Postgres, ej: "08:30:00"
  reminde: boolean; // Indica si tiene recordatorio previo (escrito 'reminde' en tu BD)
  reminder_minutes: number; // Minutos antes para el recordatorio
  is_active: boolean; // true = se debe programar | false = no debe sonar
  notification_date: string | null; // Fecha puntual (ej: "2026-12-05") si no es recurrente por días
  // Lista de días desde la tabla notification_days (puede venir como números [1,3] o como objetos [{ day_of_week: 1 }])
  notification_days?: Array<number | { day_of_week: number }>;
}
