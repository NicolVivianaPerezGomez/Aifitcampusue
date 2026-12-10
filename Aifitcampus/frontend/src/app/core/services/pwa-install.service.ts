import { Injectable, computed, signal } from '@angular/core';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type NavegadorPwa = 'chrome' | 'edge' | 'opera' | 'safari' | 'firefox' | 'otro';

/**
 * Gestiona instalación PWA: beforeinstallprompt cuando existe,
 * y guía manual para navegadores que no lo exponen (p. ej. Opera/Safari).
 */
@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private readonly dismissKey = 'pwa-install-dismissed';

  readonly yaInstalada = signal(false);
  readonly promptNativoDisponible = signal(false);
  readonly instalando = signal(false);
  readonly mostrarGuia = signal(false);
  readonly navegador = signal<NavegadorPwa>('otro');
  readonly bannerDescartado = signal(false);

  readonly sePuedeMostrarOpcion = computed(
    () => !this.yaInstalada() && !this.bannerDescartado(),
  );

  readonly instrucciones = computed(() => {
    switch (this.navegador()) {
      case 'opera':
        return 'En Opera: menú (⋮) → “Instalar Pausas Activas…” o “Página web como aplicación…”.';
      case 'edge':
        return 'En Edge: icono de instalación en la barra de direcciones o menú (⋯) → “Aplicaciones” → “Instalar este sitio como una aplicación”.';
      case 'chrome':
        return 'En Chrome: icono de instalación en la barra de direcciones (monitor con flecha) o menú (⋮) → “Instalar aplicación…”.';
      case 'safari':
        return 'En Safari: botón Compartir → “Agregar a pantalla de inicio”.';
      case 'firefox':
        return 'Firefox tiene soporte limitado de PWA en escritorio. Usa Chrome, Edge u Opera para instalar.';
      default:
        return 'Abre el menú del navegador y busca la opción “Instalar aplicación” o “Agregar a pantalla de inicio”.';
    }
  });

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }

    this.navegador.set(this.detectarNavegador());
    this.yaInstalada.set(this.detectarInstalada());
    this.bannerDescartado.set(sessionStorage.getItem(this.dismissKey) === '1');

    if (this.yaInstalada()) {
      return;
    }

    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      this.promptNativoDisponible.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.promptNativoDisponible.set(false);
      this.yaInstalada.set(true);
      this.mostrarGuia.set(false);
      this.bannerDescartado.set(true);
      sessionStorage.removeItem(this.dismissKey);
    });
  }

  /** Intenta el prompt nativo; si no existe, muestra la guía del navegador. */
  async instalar(): Promise<boolean> {
    if (this.yaInstalada()) {
      return true;
    }

    if (this.deferredPrompt) {
      this.instalando.set(true);
      try {
        await this.deferredPrompt.prompt();
        const choice = await this.deferredPrompt.userChoice;
        this.deferredPrompt = null;
        this.promptNativoDisponible.set(false);
        if (choice.outcome === 'accepted') {
          this.yaInstalada.set(true);
          this.mostrarGuia.set(false);
          return true;
        }
        this.mostrarGuia.set(true);
        return false;
      } finally {
        this.instalando.set(false);
      }
    }

    this.mostrarGuia.set(true);
    return false;
  }

  abrirGuia(): void {
    if (!this.yaInstalada()) {
      this.mostrarGuia.set(true);
    }
  }

  ocultarBanner(): void {
    this.mostrarGuia.set(false);
    this.bannerDescartado.set(true);
    sessionStorage.setItem(this.dismissKey, '1');
  }

  cerrarGuia(): void {
    this.mostrarGuia.set(false);
  }

  private detectarInstalada(): boolean {
    const mediaStandalone = window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone =
      'standalone' in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    return mediaStandalone || iosStandalone;
  }

  private detectarNavegador(): NavegadorPwa {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('edg/')) return 'edge';
    if (ua.includes('opr/') || ua.includes('opera')) return 'opera';
    if (ua.includes('firefox/')) return 'firefox';
    if (/iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      return 'safari';
    }
    if (ua.includes('chrome/') && !ua.includes('edg/')) return 'chrome';
    if (ua.includes('safari/') && !ua.includes('chrome/')) return 'safari';
    return 'otro';
  }
}
