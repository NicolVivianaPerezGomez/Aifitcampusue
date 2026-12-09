import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AnalisisSentimiento,
  SolicitudAnalisisSentimiento,
} from '../interfaces/analisis-sentimiento';

/**
 * Cliente HTTP del análisis de sentimiento.
 * La API key de Gemini vive solo en el backend.
 */
@Injectable({ providedIn: 'root' })
export class SentimientoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/sentiment/analyze`;

  analizar(payload: SolicitudAnalisisSentimiento): Promise<AnalisisSentimiento> {
    return firstValueFrom(this.http.post<AnalisisSentimiento>(this.url, payload));
  }
}
