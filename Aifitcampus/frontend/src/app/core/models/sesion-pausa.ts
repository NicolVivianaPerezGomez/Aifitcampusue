import { AnalisisSentimiento } from '../interfaces/analisis-sentimiento';
import { EstadoAnimo } from '../interfaces/animo';

/**
 * Modelo de una sesión de pausa activa en curso.
 * Encapsula ánimo, comentario opcional y el análisis de sentimiento.
 */
export class SesionPausa {
  constructor(
    public animoInicial: EstadoAnimo | null = null,
    public comentario: string = '',
    public analisis: AnalisisSentimiento | null = null,
    public fechaInicio: Date = new Date(),
  ) {}

  tieneAnimo(): boolean {
    return this.animoInicial !== null;
  }

  tieneAnalisis(): boolean {
    return this.analisis !== null;
  }

  conAnimo(animo: EstadoAnimo): SesionPausa {
    return new SesionPausa(animo, this.comentario, null, this.fechaInicio);
  }

  conComentario(comentario: string): SesionPausa {
    return new SesionPausa(this.animoInicial, comentario, null, this.fechaInicio);
  }

  conAnalisis(analisis: AnalisisSentimiento): SesionPausa {
    return new SesionPausa(this.animoInicial, this.comentario, analisis, this.fechaInicio);
  }

  sinAnalisis(): SesionPausa {
    return new SesionPausa(this.animoInicial, this.comentario, null, this.fechaInicio);
  }
}
