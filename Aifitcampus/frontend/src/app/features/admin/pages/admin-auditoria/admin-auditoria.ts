import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AuditoriaService, AuditEntry, AuditFilter } from '../../../../core/services/auditoria.service';
import { UsuariosService } from '../../../../core/services/usuarios.service';
import { mensajeError } from '../../../../core/services/api-error';

type EstadoUsuario = 'todos' | 'activos' | 'inactivos';
type EntidadAuditoria = '' | 'routine_logs' | 'exercises';

const ACCIONES_POR_ENTIDAD: Record<EntidadAuditoria, string[]> = {
  '': ['CREATE', 'UPDATE', 'DELETE', 'ACTIVATE', 'DEACTIVATE', 'COMPLETE', 'ABANDON'],
  routine_logs: ['COMPLETE', 'ABANDON'],
  exercises: ['CREATE', 'DELETE', 'UPDATE', 'ACTIVATE', 'DEACTIVATE'],
};

/**
 * Auditoría: listado de acciones registradas en el sistema.
 * Datos del backend: GET /api/audits
 */
@Component({
  selector: 'app-admin-auditoria',
  styleUrl: './admin-auditoria.css',
  templateUrl: './admin-auditoria.html',
})
export class AdminAuditoria implements OnInit {
  private readonly auditoriaService = inject(AuditoriaService);
  private readonly usuariosService = inject(UsuariosService);

  readonly registros = signal<AuditEntry[]>([]);
  readonly cargando = signal(true);
  readonly exportando = signal(false);
  readonly error = signal('');

  readonly estadoUsuario = signal<EstadoUsuario>('todos');
  readonly entidad = signal<EntidadAuditoria>('');
  readonly accion = signal('');
  /** Departamentos existentes en users.department, para el filtro. */
  readonly departamentos = signal<string[]>([]);
  readonly departamento = signal('');

  /** Acciones válidas según la entidad seleccionada. */
  readonly accionesDisponibles = computed(() => ACCIONES_POR_ENTIDAD[this.entidad()]);

  async ngOnInit(): Promise<void> {
    void this.cargarDepartamentos();
    await this.cargar();
  }

  /** Lista los departamentos distintos de los usuarios (para el filtro). */
  private async cargarDepartamentos(): Promise<void> {
    try {
      const usuarios = await this.usuariosService.listar();
      const distintos = [
        ...new Set(
          usuarios
            .map((u) => u.department?.trim())
            .filter((d): d is string => !!d),
        ),
      ].sort((a, b) => a.localeCompare(b, 'es'));
      this.departamentos.set(distintos);
    } catch {
      // Sin departamentos el filtro simplemente no muestra opciones.
      this.departamentos.set([]);
    }
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set('');
    try {
      this.registros.set(await this.auditoriaService.listar({ ...this.filtroActual(), limit: 100 }));
    } catch (error) {
      this.error.set(mensajeError(error, 'No fue posible cargar la auditoría.'));
    } finally {
      this.cargando.set(false);
    }
  }

  /** Descarga en Excel todos los registros que coinciden con los filtros activos. */
  async exportar(): Promise<void> {
    if (this.exportando() || this.cargando()) return;
    this.exportando.set(true);
    this.error.set('');
    try {
      const registros = await this.auditoriaService.listar(this.filtroActual());
      if (registros.length === 0) {
        this.error.set('No hay registros para exportar con los filtros seleccionados.');
        return;
      }
      this.descargarExcel(registros);
    } catch (error) {
      this.error.set(mensajeError(error, 'No fue posible exportar la auditoría.'));
    } finally {
      this.exportando.set(false);
    }
  }

  /** Filtros elegidos en la pantalla, sin límite de filas. */
  private filtroActual(): AuditFilter {
    const filtro: AuditFilter = {};
    const estado = this.estadoUsuario();
    if (estado !== 'todos') filtro.userActive = estado === 'activos';
    if (this.departamento()) filtro.department = this.departamento();
    if (this.entidad()) filtro.entity = this.entidad();
    if (this.accion()) filtro.action = this.accion();
    return filtro;
  }

  private descargarExcel(registros: AuditEntry[]): void {
    const encabezados = ['Fecha', 'Usuario', 'Departamento', 'Acción', 'Entidad', 'Descripción'];
    const anchos = [150, 220, 160, 120, 140, 460];
    const celdasTitulo = `<Cell ss:MergeAcross="5" ss:StyleID="titulo"><Data ss:Type="String">${this.escaparXml('Auditoría de Pausas Activas')}</Data></Cell>`;
    const celdasFiltro = `<Cell ss:MergeAcross="5" ss:StyleID="subtitulo"><Data ss:Type="String">${this.escaparXml(this.resumenFiltro(registros.length))}</Data></Cell>`;
    const celdasEncabezado = encabezados
      .map((titulo) => `<Cell ss:StyleID="encabezado"><Data ss:Type="String">${titulo}</Data></Cell>`)
      .join('');
    const filas = registros
      .map((registro, indice) => {
        const par = indice % 2 === 1;
        const base = par ? 'filaAlt' : 'fila';
        const valores = [
          this.formatearFecha(registro.createdAt),
          registro.userName ?? (registro.userId ? `Usuario #${registro.userId}` : '—'),
          registro.userDepartment ?? '—',
          registro.action,
          registro.entity,
          registro.description ?? '—',
        ];
        const celdas = valores
          .map((valor, columna) => {
            const estilo = columna === 3 ? this.estiloAccion(valor) : columna === 5 ? `${base}Texto` : base;
            return `<Cell ss:StyleID="${estilo}"><Data ss:Type="String">${this.escaparXml(valor)}</Data></Cell>`;
          })
          .join('');
        return `<Row ss:AutoFitHeight="1">${celdas}</Row>`;
      })
      .join('');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="titulo"><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="18" ss:Color="#0C1467"/><Interior ss:Color="#F4F6FB" ss:Pattern="Solid"/><Alignment ss:Vertical="Center" ss:Indent="1"/></Style>
  <Style ss:ID="subtitulo"><Font ss:FontName="Calibri" ss:Size="11" ss:Color="#5C6578"/><Interior ss:Color="#F4F6FB" ss:Pattern="Solid"/><Alignment ss:Vertical="Center" ss:WrapText="1" ss:Indent="1"/></Style>
  <Style ss:ID="encabezado"><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="11" ss:Color="#FFFFFF"/><Interior ss:Color="#0C1467" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders>${this.borde('#0C1467')}</Borders></Style>
  <Style ss:ID="fila"><Font ss:FontName="Calibri" ss:Size="11" ss:Color="#1C2340"/><Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/><Alignment ss:Vertical="Center"/><Borders>${this.borde('#E6E9F2')}</Borders></Style>
  <Style ss:ID="filaAlt"><Font ss:FontName="Calibri" ss:Size="11" ss:Color="#1C2340"/><Interior ss:Color="#F7F8FC" ss:Pattern="Solid"/><Alignment ss:Vertical="Center"/><Borders>${this.borde('#E6E9F2')}</Borders></Style>
  <Style ss:ID="filaTexto"><Font ss:FontName="Calibri" ss:Size="11" ss:Color="#1C2340"/><Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/><Alignment ss:Vertical="Center" ss:WrapText="1"/><Borders>${this.borde('#E6E9F2')}</Borders></Style>
  <Style ss:ID="filaAltTexto"><Font ss:FontName="Calibri" ss:Size="11" ss:Color="#1C2340"/><Interior ss:Color="#F7F8FC" ss:Pattern="Solid"/><Alignment ss:Vertical="Center" ss:WrapText="1"/><Borders>${this.borde('#E6E9F2')}</Borders></Style>
  ${this.estilosAccion()}
 </Styles>
 <Worksheet ss:Name="Auditoría">
  <Table>
   ${anchos.map((ancho) => `<Column ss:AutoFitWidth="0" ss:Width="${ancho}"/>`).join('')}
   <Row ss:Height="32">${celdasTitulo}</Row>
   <Row ss:Height="36">${celdasFiltro}</Row>
   <Row ss:Height="22">${celdasEncabezado}</Row>
   ${filas}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <FreezePanes/>
   <FrozenNoSplit/>
   <SplitHorizontal>3</SplitHorizontal>
   <TopRowBottomPane>3</TopRowBottomPane>
   <ActivePane>2</ActivePane>
  </WorksheetOptions>
 </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `auditoria-${new Date().toISOString().slice(0, 10)}.xls`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  private resumenFiltro(total: number): string {
    const usuario =
      this.estadoUsuario() === 'activos' ? 'Activos' : this.estadoUsuario() === 'inactivos' ? 'Inactivos' : 'Todos';
    const partes = [
      `Usuario: ${usuario}`,
      `Departamento: ${this.departamento() || 'Todos'}`,
      `Entidad: ${this.entidad() || 'Todas'}`,
      `Acción: ${this.accion() || 'Todas'}`,
      `Generado: ${this.formatearFecha(new Date().toISOString())}`,
      `${total} registro${total === 1 ? '' : 's'}`,
    ];
    return partes.join('   ·   ');
  }

  private estiloAccion(accion: string): string {
    const clave = accion.toLowerCase();
    const conocidas = ['create', 'update', 'delete', 'deactivate', 'activate', 'complete', 'abandon'];
    return conocidas.includes(clave) ? `accion_${clave}` : 'fila';
  }

  private estilosAccion(): string {
    const colores: Record<string, [string, string]> = {
      create: ['#DEF8ED', '#16804C'],
      complete: ['#DEF8ED', '#16804C'],
      update: ['#E7ECF8', '#182987'],
      activate: ['#E7ECF8', '#0C1467'],
      delete: ['#FDE8EC', '#D80F2E'],
      deactivate: ['#FDE8EC', '#D80F2E'],
      abandon: ['#FFF4E5', '#B86E00'],
    };
    return Object.entries(colores)
      .map(
        ([accion, [fondo, texto]]) =>
          `<Style ss:ID="accion_${accion}"><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10" ss:Color="${texto}"/><Interior ss:Color="${fondo}" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders>${this.borde('#E6E9F2')}</Borders></Style>`,
      )
      .join('');
  }

  private borde(color: string): string {
    return ['Left', 'Right', 'Top', 'Bottom']
      .map((lado) => `<Border ss:Position="${lado}" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="${color}"/>`)
      .join('');
  }

  private escaparXml(valor: string): string {
    return valor
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  cambiarEstadoUsuario(valor: string): void {
    this.estadoUsuario.set(valor as EstadoUsuario);
    void this.cargar();
  }

  cambiarEntidad(valor: string): void {
    const entidad = valor as EntidadAuditoria;
    this.entidad.set(entidad);
    if (!ACCIONES_POR_ENTIDAD[entidad].includes(this.accion())) {
      this.accion.set('');
    }
    void this.cargar();
  }

  cambiarAccion(valor: string): void {
    this.accion.set(valor);
    void this.cargar();
  }

  cambiarDepartamento(valor: string): void {
    this.departamento.set(valor);
    void this.cargar();
  }

  limpiarFiltros(): void {
    this.estadoUsuario.set('todos');
    this.departamento.set('');
    this.entidad.set('');
    this.accion.set('');
    void this.cargar();
  }

  formatearFecha(fecha: string | null): string {
    if (!fecha) return '—';
    return new Date(fecha).toLocaleString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
