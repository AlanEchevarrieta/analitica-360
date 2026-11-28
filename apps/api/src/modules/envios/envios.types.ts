export type ProveedorEnvio = 'zipnova' | 'andreani' | 'correo_argentino';

export interface CredencialesZipnova {
  cuentaId: number;
  origenId: number | null;
  token: string;
  secreto: string;
  verificadoEn?: string;
}

export interface CredencialesAndreani {
  usuario: string;
  clave: string;
  cliente: string;
  contratoDomicilio: string;
  contratoSucursal: string | null;
  cpOrigen: string;
  provinciaOrigen: string;
  localidadOrigen: string;
  calleOrigen: string;
  numeroOrigen: string;
  sucursalOrigen: string | null;
  sandbox: boolean;
  verificadoEn?: string;
}

export interface CredencialesCorreoArgentino {
  usuario: string;
  clave: string;
  customerId: string;
  cpOrigen: string;
  remitenteNombre: string;
  remitenteEmail: string;
  provinciaOrigen: string;
  localidadOrigen: string;
  calleOrigen: string;
  alturaOrigen: string;
  sandbox: boolean;
  verificadoEn?: string;
}

export interface BovedaEnvios {
  version: 2;
  zipnova?: CredencialesZipnova;
  andreani?: CredencialesAndreani;
  correo_argentino?: CredencialesCorreoArgentino;
}

/**
 * Lee las credenciales cifradas manteniendo 100% compatibilidad con el formato histórico
 * de Zipnova ({ token, secreto }) y con el nuevo contenedor multi-transportista (v2).
 */
export function leerBoveda(jsonDescifrado: string, legacyCuentaId: number, legacyOrigenId: number | null, legacyVerificado?: Date | null): BovedaEnvios {
  const raw = JSON.parse(jsonDescifrado) as Record<string, unknown>;
  if (raw && raw.version === 2) {
    return raw as unknown as BovedaEnvios;
  }
  // Formato legado: { token, secreto } de Zipnova
  if (typeof raw?.token === 'string' && typeof raw?.secreto === 'string') {
    return {
      version: 2,
      zipnova: {
        cuentaId: legacyCuentaId,
        origenId: legacyOrigenId,
        token: raw.token,
        secreto: raw.secreto,
        verificadoEn: legacyVerificado?.toISOString(),
      },
    };
  }
  return { version: 2 };
}

export function proveedoresActivos(boveda: BovedaEnvios): ProveedorEnvio[] {
  const lista: ProveedorEnvio[] = [];
  if (boveda.andreani) lista.push('andreani');
  if (boveda.correo_argentino) lista.push('correo_argentino');
  if (boveda.zipnova) lista.push('zipnova');
  return lista;
}
