import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs/operators';

/**
 * Detecta nuevas versiones del Service Worker y permite activarlas
 * con confirmación del usuario (evita recargas sorpresa).
 */
@Injectable({ providedIn: 'root' })
export class PwaUpdateService {
  private readonly updates = inject(SwUpdate, { optional: true });

  readonly actualizacionDisponible = signal(false);
  readonly actualizando = signal(false);

  constructor() {
    if (!this.updates?.isEnabled) {
      return;
    }

    this.updates.versionUpdates
      .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'))
      .subscribe(() => this.actualizacionDisponible.set(true));

    // Revisa actualizaciones en idle, no durante el arranque inicial.
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(() => void this.buscarActualizacion(), { timeout: 15000 });
    } else {
      globalThis.setTimeout(() => void this.buscarActualizacion(), 12000);
    }
  }

  async buscarActualizacion(): Promise<void> {
    if (!this.updates?.isEnabled) {
      return;
    }
    try {
      await this.updates.checkForUpdate();
    } catch {
      // Silencioso: no bloquear la UI si falla la verificación.
    }
  }

  async aplicarActualizacion(): Promise<void> {
    if (!this.updates?.isEnabled || this.actualizando()) {
      return;
    }

    this.actualizando.set(true);
    try {
      await this.updates.activateUpdate();
      document.location.reload();
    } catch {
      this.actualizando.set(false);
      this.actualizacionDisponible.set(true);
    }
  }

  posponer(): void {
    this.actualizacionDisponible.set(false);
  }
}
