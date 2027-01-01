import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';

const MIME_POR_EXT: Record<string, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
};

/**
 * Dónde se guardan los archivos públicos (fotos de productos, logos) y privados.
 * Si `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY` y `S3_SECRET_KEY` están definidos,
 * usa MinIO / S3 compatible (`forcePathStyle: true`); si no, guarda en carpeta local.
 */
@Injectable()
export class AlmacenArchivosService {
  private readonly s3: S3Client | null;
  private readonly bucket: string | null;
  private readonly bucketPrivados: string | null;

  constructor(private readonly config: ConfigService<Env, true>) {
    const endpoint = this.config.get('S3_ENDPOINT', { infer: true });
    const bucket = this.config.get('S3_BUCKET', { infer: true });
    const accessKeyId = this.config.get('S3_ACCESS_KEY', { infer: true });
    const secretAccessKey = this.config.get('S3_SECRET_KEY', { infer: true });

    if (endpoint && bucket && accessKeyId && secretAccessKey) {
      this.s3 = new S3Client({
        endpoint,
        region: this.config.get('S3_REGION', { infer: true }),
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
      });
      this.bucket = bucket;
      this.bucketPrivados = this.config.get('S3_BUCKET_PRIVADOS', { infer: true }) || null;
    } else {
      this.s3 = null;
      this.bucket = null;
      this.bucketPrivados = null;
    }
  }

  static carpetaLocal(dir?: string) {
    return resolve(dir || join(process.cwd(), 'uploads'));
  }

  private urlPublica() {
    return (
      this.config.get('ARCHIVOS_URL_PUBLICA', { infer: true }) ||
      `http://localhost:${this.config.get('PORT', { infer: true })}/archivos`
    ).replace(/\/+$/, '');
  }

  /** Guarda el archivo y devuelve su URL pública y la clave para borrarlo. */
  async guardar(empresaId: string, contenido: Buffer, extension: string): Promise<{ url: string; clave: string }> {
    const clave = `${empresaId}/${randomUUID()}.${extension}`;
    if (this.s3 && this.bucket) {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: clave,
          Body: contenido,
          ContentType: MIME_POR_EXT[extension.toLowerCase()] || 'application/octet-stream',
          CacheControl: 'public, max-age=2592000, immutable',
        }),
      );
      return { url: `${this.urlPublica()}/${clave}`, clave };
    }

    const carpeta = AlmacenArchivosService.carpetaLocal(this.config.get('ARCHIVOS_DIR', { infer: true }));
    await mkdir(join(carpeta, empresaId), { recursive: true });
    await writeFile(join(carpeta, clave), contenido);
    return { url: `${this.urlPublica()}/${clave}`, clave };
  }

  /** Lee un archivo de esta empresa a partir de su URL pública (null si no es nuestro o no existe). */
  async leerDeUrl(empresaId: string, url: string | null): Promise<Buffer | null> {
    const clave = url?.split('/').slice(-2).join('/');
    if (!clave?.startsWith(`${empresaId}/`) || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(clave)) return null;

    if (this.s3 && this.bucket) {
      try {
        const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: clave }));
        const bytes = await res.Body?.transformToByteArray();
        if (bytes) return Buffer.from(bytes);
      } catch {
        // Fallback a carpeta local si aún quedan archivos previos a la migración.
      }
    }

    const carpeta = AlmacenArchivosService.carpetaLocal(this.config.get('ARCHIVOS_DIR', { infer: true }));
    return readFile(join(carpeta, clave)).catch(() => null);
  }

  async borrar(clave: string): Promise<void> {
    // La clave la genera el sistema (empresa/uuid.ext): nunca rutas con "..".
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(clave)) return;

    if (this.s3 && this.bucket) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: clave })).catch(() => {});
    }

    const carpeta = AlmacenArchivosService.carpetaLocal(this.config.get('ARCHIVOS_DIR', { infer: true }));
    await unlink(join(carpeta, clave)).catch(() => {});
  }

  private async borrarPrefijoS3(bucket: string, empresaId: string): Promise<void> {
    if (!this.s3) return;
    let continuationToken: string | undefined;
    do {
      const list = await this.s3.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: `${empresaId}/`,
          ContinuationToken: continuationToken,
        }),
      );
      const objects = (list.Contents || []).map((o) => o.Key).filter((k): k is string => Boolean(k)).map((Key) => ({ Key }));
      if (objects.length > 0) {
        await this.s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects } }));
      }
      continuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (continuationToken);
  }

  /** Borra todas las fotos, logos y documentos privados de una empresa (baja de la cuenta). */
  async borrarEmpresa(empresaId: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/.test(empresaId)) return;

    if (this.s3 && this.bucket) {
      await this.borrarPrefijoS3(this.bucket, empresaId).catch(() => {});
      if (this.bucketPrivados) {
        await this.borrarPrefijoS3(this.bucketPrivados, empresaId).catch(() => {});
      }
    }

    const carpeta = AlmacenArchivosService.carpetaLocal(this.config.get('ARCHIVOS_DIR', { infer: true }));
    await rm(join(carpeta, empresaId), { recursive: true, force: true });
    await rm(join(this.carpetaPrivada(), empresaId), { recursive: true, force: true });
  }

  // ---- Documentos privados (contratos, facturas de proveedores…) ----
  // Van a otra carpeta (o bucket privado separado) que NO se publica en /archivos: solo se leen con sesión.

  private carpetaPrivada() {
    return resolve(this.config.get('ARCHIVOS_PRIVADOS_DIR', { infer: true }) || join(process.cwd(), 'uploads-privados'));
  }

  private static clavePrivadaValida(clave: string) {
    return /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(clave);
  }

  async guardarPrivado(empresaId: string, contenido: Buffer, extension: string): Promise<string> {
    const clave = `${empresaId}/${randomUUID()}.${extension}`;
    if (this.s3 && this.bucketPrivados) {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucketPrivados,
          Key: clave,
          Body: contenido,
          ContentType: MIME_POR_EXT[extension.toLowerCase()] || 'application/octet-stream',
        }),
      );
      return clave;
    }

    await mkdir(join(this.carpetaPrivada(), empresaId), { recursive: true });
    await writeFile(join(this.carpetaPrivada(), clave), contenido);
    return clave;
  }

  /** Solo claves de esta empresa (empresa/uuid.ext): nunca rutas con "..". */
  async leerPrivado(empresaId: string, clave: string): Promise<Buffer | null> {
    if (!clave.startsWith(`${empresaId}/`) || !AlmacenArchivosService.clavePrivadaValida(clave)) return null;

    if (this.s3 && this.bucketPrivados) {
      try {
        const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucketPrivados, Key: clave }));
        const bytes = await res.Body?.transformToByteArray();
        if (bytes) return Buffer.from(bytes);
      } catch {
        // Fallback local si existía antes.
      }
    }

    return readFile(join(this.carpetaPrivada(), clave)).catch(() => null);
  }

  async borrarPrivado(empresaId: string, clave: string): Promise<void> {
    if (!clave.startsWith(`${empresaId}/`) || !AlmacenArchivosService.clavePrivadaValida(clave)) return;

    if (this.s3 && this.bucketPrivados) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucketPrivados, Key: clave })).catch(() => {});
    }

    await unlink(join(this.carpetaPrivada(), clave)).catch(() => {});
  }
}
