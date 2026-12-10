import { Injectable, computed, signal } from '@angular/core';

/** Estado de conectividad del navegador (nivel 1 offline). */
@Injectable({ providedIn: 'root' })
export class ConnectionService {
  private readonly onlineSignal = signal(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  readonly enLinea = this.onlineSignal.asReadonly();
  readonly sinConexion = computed(() => !this.onlineSignal());

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }
    window.addEventListener('online', () => this.onlineSignal.set(true));
    window.addEventListener('offline', () => this.onlineSignal.set(false));
  }
}
