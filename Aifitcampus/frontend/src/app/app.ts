import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { BarraAccesibilidad } from './shared/components/barra-accesibilidad/barra-accesibilidad';
import { PwaBanners } from './shared/components/pwa-banners/pwa-banners';

@Component({
  imports: [RouterOutlet, BarraAccesibilidad, PwaBanners],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('Pausas Activas');
  /** Solo mostrar accesibilidad con sesión activa (después del login). */
  protected readonly auth = inject(AuthService);
}
