import { describe, expect, it } from 'vitest';
import {
  armarHtmlCorreoAuto,
  escaparHtml,
  fechaIsoAR,
  normalizarConfigReceta,
  obtenerRecetaDefinicion,
  RECETAS_AUTOMATIZACION,
  validarConfigReceta,
} from './automatizaciones.util.js';

describe('automatizaciones.util', () => {
  it('define las 5 recetas esperadas con ids únicos', () => {
    const ids = RECETAS_AUTOMATIZACION.map((r) => r.id);
    expect(new Set(ids).size).toBe(5);
    expect(obtenerRecetaDefinicion('turnos_recordatorio_email')?.tipoEvento).toBe('auto.turno_recordatorio');
    expect(obtenerRecetaDefinicion('inexistente')).toBeNull();
  });

  it('valida y aplica defaults en configuración de cada receta', () => {
    expect(validarConfigReceta('turnos_recordatorio_email', { horasAntes: '12' })).toEqual({
      horasAntes: 12,
      mensajeExtra: '',
    });
    expect(validarConfigReceta('stock_minimo_alerta_email', { emailDestino: 'admin@tienda.com' })).toEqual({
      emailDestino: 'admin@tienda.com',
    });
    expect(() => validarConfigReceta('stock_minimo_alerta_email', { emailDestino: 'invalido' })).toThrow();
    expect(() => validarConfigReceta('cliente_inactivo_email', { diasInactividad: 5 })).toThrow();
  });

  it('normaliza configuraciones corruptas devolviendo defaults seguros', () => {
    expect(normalizarConfigReceta('presupuesto_seguimiento_email', { diasSinRespuesta: 999 })).toEqual({
      diasSinRespuesta: 3,
      mensajeExtra: '',
    });
  });

  it('formatea fecha ISO en zona horaria Argentina', () => {
    const d = new Date('2027-01-02T01:30:00Z'); // 22:30 del 01/01 en AR
    expect(fechaIsoAR(d)).toBe('2027-01-01');
  });

  it('arma HTML escapando XSS y generando texto plano coherente', () => {
    const res = armarHtmlCorreoAuto({
      empresaNombre: 'Casa <Norte>',
      titulo: 'Aviso',
      parrafos: ['Hola <script>alert(1)</script>'],
      notaExtra: 'Nota "especial"',
    });
    expect(res.html).not.toContain('<script>');
    expect(res.html).toContain(escaparHtml('<script>alert(1)</script>'));
    expect(res.texto).toContain('Nota "especial"');
    expect(res.texto).toContain('Casa <Norte>');
  });
});
