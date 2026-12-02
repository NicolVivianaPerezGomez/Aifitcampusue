//ngZone indica a Angular de forma manual que ocurrio una acción en el teléfono, actualizate
/*Angular por defecto usa Zone.js vigila los eventos al hacer click en pantalla
pero puede fallar con librerias como local-notifications en celulares*/
import { Injectable, NgZone } from '@angular/core'; // CORREGIDO
import { HttpClient } from '@angular/common/http'; // Permite hacer peticiones HTTP (GET) al backend
import { firstValueFrom } from 'rxjs'; // Convierte el Observable de HttpClient en una Promesa para usar async/await
import { LocalNotifications, LocalNotificationSchema, ActionPerformed } from '@capacitor/local-notifications';
import { BackendNotification } from '../interfaces/local-notification-mock';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';

@Injectable({
  //indica que el servicio puede ser ser gestionado por inyector de dependencias de Angular
  providedIn: 'root',
})
export class LocalNotification {
  // Endpoint de tu backend que devuelve las notificaciones de la BD
  private readonly apiUrl = `${environment.apiUrl}/notifications`;

  //cada que se ejecute una instancia del código
  //se inyecta el router para redirigir al usuario al dar click en la notiifcación
  //también se inyecta HttpClient para consultar el endpoint
  constructor(
    private router: Router,
    private ngZone: NgZone,
    private http: HttpClient
  ) {
    this.initNotificationListeners();
  }

  //MÉTODO PARA NAVEGAR AL DASHBOARD DEL USUARIO

  private initNotificationListeners(): void { //private solo puede ser llamado dentro del mismo servicio
    //addListener método de local-notification para escuchar eventos
    LocalNotifications.addListener(
      'localNotificationActionPerformed', //evento de capacitor que se dispara al darle click a la notif
      (action: ActionPerformed) => { //función que recibe la respuesta del evento
        this.ngZone.run(() => { //ngZone corre manualmente lo que contenga el método
          this.router.navigate(['/user/inicio']); //navega a la url
        });
      },
    );
  }

  /*PERMISOS DEL USUARIO PARA NOTIFIACIONES*/

  //async coniverte a la función en asincrona, devuelve siempre una promesa, un resultado futuro
  //Promesa es un dato que se recibira e el futuro de tipo boolean
  async requestPermissions(): Promise<boolean> {
    //await detiene el código hasta obtener el dato
    const status = await LocalNotifications.requestPermissions();
    return status.display === 'granted'; //retorna estado "otorgado"
  }

  /* CONSULTAR LA BD, FILTRAR ACTIVAS Y PROGRAMARLAS POR HORA Y DÍA */

  //función asincronica que devuelve una promesa void (se completa pero no devuelve un valor)
  async syncNotificationsFromBackend(): Promise<void> {
    //el código espera la respuesta del método requestPermissions()
    const hasPermission = await this.requestPermissions();

    //Si no hay permisos (!)
    if (!hasPermission) {
      //muestra un mensaje de advertencia en consola
      console.warn('Permiso para notifiación denegado');
      return; //se detiene
    }

    //Si SI hay permisos

    try {
      // Hacemos el GET al endpoint y esperamos el arreglo con las notificaciones de tu BD
      const backendData = await firstValueFrom(
        this.http.get<BackendNotification[]>(this.apiUrl)
      );

      // Filtramos para dejar únicamente las notificaciones que estén activas (is_active === true)
      const activeNotifications = backendData.filter((n) => n.is_active === true);

      // Borramos las notificaciones que estaban programadas antes en el teléfono
      // Así si desactivaste o editaste una en la BD, no seguirá sonando la versión vieja
      await this.cancelAllPending();

      // Si no hay ninguna notificación activa en la BD, nos detenemos aquí
      if (activeNotifications.length === 0) {
        console.log('No hay notificaciones activas en la base de datos.');
        return;
      }

      /*se deben de convertir los datos en el formato exigido por capacitor
        por eso el tipo de dato es LocalNotificationSchema[]*/
      const notificationsList: LocalNotificationSchema[] = [];

      // Recorremos cada notificación activa que vino de la BD
      for (const item of activeNotifications) {
        // Separamos "HH:MM:SS" (ej: "08:30:00") para obtener la hora y los minutos como números
        const [hourStr, minuteStr] = item.notification_time.split(':');
        const hour = Number(hourStr);
        const minute = Number(minuteStr);

        // CASO A: La notificación tiene días de la semana en notification_days
        if (item.notification_days && item.notification_days.length > 0) {
          for (const dayEntry of item.notification_days) {
            // Sacamos el número del día (sirve tanto si viene [1, 3] como [{ day_of_week: 1 }])
            const dbDay = typeof dayEntry === 'number' ? dayEntry : dayEntry.day_of_week;

            // 0=Domingo..6=Sábado, pero Capacitor usa 1=Domingo..7=Sábado
            // No se si en la tu BD ya guardo 1=Domingo..7=Sábado, quitar el "+ 1"
            const capacitorWeekday = dbDay + 1;

            notificationsList.push({
              //formato exigido por capacitor
              // ID único por día (ej: id 5 el lunes = 52) para que un día no sobrescriba al otro
              id: item.id * 10 + capacitorWeekday,
              title: item.name, // Título desde la columna 'name'
              body: item.description, // Mensaje desde la columna 'description'
              schedule: {
                // 'on' programa la notificación cada vez que coincida día de la semana, hora y minuto
                on: {
                  weekday: capacitorWeekday,
                  hour: hour,
                  minute: minute,
                },
                repeats: true, // Hace que se repita todas las semanas
                allowWhileIdle: true, // Permite que suene aunque el teléfono esté en reposo/ahorro de batería
              },
              smallIcon: 'ic_mi_notificacion', //icono de la barra de notificaciones
              actionTypeId: '', //contiene acciones específicas
              extra: { targetRoute: '/user/inicio', routineId: item.routine_id }, //info adicional oculta
            });
          }
        }
        // CASO B: No tiene días repetitivos, pero tiene una fecha puntual en notification_date
        else if (item.notification_date) {
          // Combinamos la fecha (YYYY-MM-DD) con la hora y minutos en un objeto Date
          const [year, month, day] = item.notification_date.split('-').map(Number);
          const scheduleDate = new Date(year, month - 1, day, hour, minute, 0);

          // Solo la programamos si esa fecha y hora aún no ha pasado
          if (scheduleDate > new Date()) {
            notificationsList.push({
              id: item.id,
              title: item.name,
              body: item.description,
              schedule: { at: scheduleDate, allowWhileIdle: true }, //objeto schedule con el horario definido
              smallIcon: 'ic_mi_notificacion', //icono de la barra de notificaciones
              actionTypeId: '', //contiene acciones específicas
              extra: { targetRoute: '/user/inicio', routineId: item.routine_id }, //info adicional oculta
            });
          }
        }
      }

      //PROGRAMAR ENVIO DE TODAS LAS NOTIFICACIONES

      /*localNotifications es un método propio de "capacitor/local-notifications
        su función es tomar el arreglo de objetos y registrarlos en el sistema operativo*/
      if (notificationsList.length > 0) {
        await LocalNotifications.schedule({
          //formato de las notificaciones que pide capactior
          notifications: notificationsList, //guarda notificationsList
        });

        console.log(`${notificationsList.length} notificaciones programadas correctamente.`);
      }
    } catch (error) {
      // Si el servidor está apagado o falla la conexión, evita que la aplicación se caiga
      console.error('Error al sincronizar notificaciones con el backend:', error);
    }
  }

  /* LIMPIAR NOTIFICACIONES PENDIENTES ANTES DE REPROGRAMAR */

  async cancelAllPending(): Promise<void> {
    // Consultamos las notificaciones que ya estaban en cola en el dispositivo
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      // Las cancelamos todas para dejar la cola limpia antes de guardar las activas de la BD
      await LocalNotifications.cancel({ notifications: pending.notifications });
      console.log(`Se cancelaron ${pending.notifications.length} notificaciones anteriores.`);
    }
  }

  //VER NOTIFICACIONES PENDIENTES EN COLA (solo para pruebas de consola jeje)

  //función asincrona que devuelve las notificaciones pendientes
  async getPendingNotifications() {
    // await detiene el código y espera la respuesta de "LocalNotifications.getPending()" propia de capacitor notifications
    const pending = await LocalNotifications.getPending();
    console.log('Notificaciones pendientes en el dispositivo:', pending); //muestra las notif pendientes
    return pending;
  }
}