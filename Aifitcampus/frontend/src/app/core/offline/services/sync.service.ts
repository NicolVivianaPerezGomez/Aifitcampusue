import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ConnectionService } from './connection.service';
import { OfflineStorageService } from './offline-storage.service';
import type { PendingOperation } from '../models/pending-operation.model';

/** Sincroniza la cola offline cuando vuelve la conexión. */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly http = inject(HttpClient);
  private readonly connection = inject(ConnectionService);
  private readonly storage = inject(OfflineStorageService);

  readonly sincronizando = signal(false);
  readonly pendientes = signal(0);
  readonly ultimoError = signal<string | null>(null);

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }
    void this.refrescarContador();
    window.addEventListener('online', () => void this.sincronizar());
  }

  async refrescarContador(): Promise<void> {
    const list = await this.storage.listarPendientes();
    this.pendientes.set(list.length);
  }

  async sincronizar(): Promise<void> {
    if (!this.connection.enLinea() || this.sincronizando()) {
      return;
    }

    this.sincronizando.set(true);
    this.ultimoError.set(null);
    try {
      const ops = await this.storage.listarPendientes();
      for (const op of ops) {
        await this.procesar(op);
      }
    } catch (error) {
      this.ultimoError.set(
        error instanceof Error ? error.message : 'Error al sincronizar operaciones offline',
      );
    } finally {
      await this.refrescarContador();
      this.sincronizando.set(false);
    }
  }

  private async procesar(op: PendingOperation): Promise<void> {
    if (op.type !== 'ROUTINE_EXECUTE') {
      await this.storage.eliminarPendiente(op.id);
      return;
    }

    const { routineId, durationSeconds, completed, completionPercentage } = op.payload;
    try {
      await firstValueFrom(
        this.http.post(`${environment.apiUrl}/routines/${routineId}/execute`, {
          durationSeconds,
          completed,
          completionPercentage,
          clientRequestId: op.id,
        }),
      );
      await this.storage.eliminarPendiente(op.id);
    } catch {
      await this.storage.actualizarPendiente({
        ...op,
        attempts: op.attempts + 1,
      });
      throw new Error(`No se pudo sincronizar la pausa ${routineId}`);
    }
  }
}
