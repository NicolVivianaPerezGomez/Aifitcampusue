import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TipoAviso, TipoRecurso } from '../../../../core/interfaces/ejercicio';
import { EjerciciosService } from '../../../../core/services/ejercicios.service';
import { mensajeError } from '../../../../core/services/api-error';
import { BACKEND_BASE } from '../../../../core/utils/recurso-local';

@Component({
  imports: [RouterLink, ReactiveFormsModule],
  selector: 'app-admin-ejercicios-formulario',
  styleUrl: './admin-ejercicios-formulario.css',
  templateUrl: './admin-ejercicios-formulario.html',
})
export class AdminEjerciciosFormulario implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly ejercicios = inject(EjerciciosService);
  private readonly router = inject(Router);
  private readonly idEjercicio = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('id')) || null;

  readonly editando = this.idEjercicio !== null;
  readonly cargandoArchivo = signal(false);
  readonly errorArchivo = signal('');
  readonly nombreArchivo = signal('');
  /** Nombre del archivo que ya tenía el ejercicio (solo en edición). */
  readonly archivoActual = signal('');
  /** Ruta corta (`/uploads/...`) del archivo recién subido, si lo hay. */
  readonly recursoSubido = signal('');
  readonly guardando = signal(false);
  readonly errorGuardar = signal('');

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(3)]],
    descripcion: ['', [Validators.required]],
    duracionSegundos: [60, [Validators.required, Validators.min(1)]],
    categoria: ['', Validators.required],
    tipoRecurso: ['video' as TipoRecurso, Validators.required],
    // La URL es opcional: solo se usa si no se sube un archivo.
    urlRecurso: [''],
    repeticiones: [5, [Validators.required, Validators.min(1)]],
    tipoAviso: ['notificacion' as TipoAviso, Validators.required],
    activo: [true],
  });

  async ngOnInit(): Promise<void> {
    if (this.idEjercicio) {
      try {
        // Asegurar que el catálogo esté cargado
        if (this.ejercicios.catalogo().length === 0) {
          await this.ejercicios.cargar();
        }
        const ejercicio = this.ejercicios.catalogo().find((e) => e.id === String(this.idEjercicio));
        if (ejercicio) {
          // En el campo se muestra la ruta corta (/uploads/...), no la URL del servidor.
          const urlCorta = ejercicio.urlRecurso.startsWith(`${BACKEND_BASE}/`)
            ? ejercicio.urlRecurso.slice(BACKEND_BASE.length)
            : ejercicio.urlRecurso;
          if (urlCorta.startsWith('/uploads/')) {
            this.archivoActual.set(urlCorta.split('/').pop() ?? '');
          }
          this.form.patchValue({
            nombre: ejercicio.nombre,
            descripcion: ejercicio.descripcion,
            duracionSegundos: ejercicio.duracionSegundos,
            categoria: ejercicio.categoria,
            tipoRecurso: ejercicio.tipoRecurso,
            urlRecurso: urlCorta,
            repeticiones: ejercicio.repeticiones > 0 ? ejercicio.repeticiones : 1,
            tipoAviso: ejercicio.tipoAviso,
            activo: ejercicio.activo,
          });
        }
      } catch (error) {
        this.errorGuardar.set(mensajeError(error, 'No fue posible cargar el ejercicio.'));
      }
    }
  }

  /**
   * Sube el archivo elegido al backend de inmediato. La URL del servidor
   * nunca se muestra: solo queda guardada internamente como /uploads/...
   */
  async onArchivo(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.errorArchivo.set('');
    this.nombreArchivo.set('');
    this.recursoSubido.set('');

    if (!file) return;

    const maxMb = 50;
    if (file.size > maxMb * 1024 * 1024) {
      this.errorArchivo.set(`El archivo supera ${maxMb} MB. Usa un video más liviano.`);
      input.value = '';
      return;
    }

    const esVideo = file.type.startsWith('video/');
    const esImagen = file.type.startsWith('image/');
    if (!esVideo && !esImagen) {
      this.errorArchivo.set('Solo se permiten archivos de video o imagen.');
      input.value = '';
      return;
    }

    this.cargandoArchivo.set(true);
    try {
      const subida = await this.ejercicios.subirArchivo(file);
      this.recursoSubido.set(subida.url);
      this.nombreArchivo.set(file.name);
      this.archivoActual.set('');
      this.form.patchValue({
        tipoRecurso: subida.tipoRecurso,
        // El campo URL queda vacío: el archivo subido es el recurso a guardar.
        urlRecurso: '',
      });
    } catch (error) {
      this.errorArchivo.set(mensajeError(error, 'No fue posible subir el archivo.'));
    } finally {
      this.cargandoArchivo.set(false);
    }
  }

  /** Si el admin escribe una URL a mano, esa manda sobre el archivo subido. */
  alEscribirUrl(): void {
    this.recursoSubido.set('');
    this.nombreArchivo.set('');
  }

  async guardar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const v = this.form.getRawValue();
    this.errorGuardar.set('');

    // El recurso es el archivo subido o, si no hubo subida, la URL escrita.
    const esEnlace = (url: string) => /^https?:\/\//i.test(url);
    const esRutaLocal = (url: string) => url.startsWith('/videos/') || url.startsWith('/uploads/');
    const url = this.recursoSubido() || v.urlRecurso.trim();

    if (!url) {
      this.errorGuardar.set('Sube un video o una imagen, o pega una URL.');
      return;
    }
    if (!esEnlace(url) && !esRutaLocal(url)) {
      this.errorGuardar.set(
        'El recurso debe ser una URL http/https, una ruta /videos/... o un archivo subido.',
      );
      return;
    }

    this.guardando.set(true);
    try {
      if (this.editando && this.idEjercicio) {
        // Editar ejercicio existente
        const categoryId = await this.ejercicios.obtenerIdCategoria(v.categoria);
        await this.ejercicios.editar(String(this.idEjercicio), {
          name: v.nombre,
          description: v.descripcion,
          durationSeconds: v.duracionSegundos,
          resourceUrl: url,
          categoryId,
          isActive: v.activo,
        });
      } else {
        // Crear nuevo ejercicio
        await this.ejercicios.crear({
          nombre: v.nombre,
          descripcion: v.descripcion,
          duracionSegundos: v.duracionSegundos,
          categoria: v.categoria,
          tipoRecurso: v.tipoRecurso,
          urlRecurso: url,
          repeticiones: v.repeticiones,
          tipoAviso: v.tipoAviso,
          activo: v.activo,
        });
      }
      void this.router.navigateByUrl('/admin/adminEjercicios');
    } catch (error) {
      this.errorGuardar.set(mensajeError(error, 'No fue posible guardar el ejercicio.'));
    } finally {
      this.guardando.set(false);
    }
  }
}
