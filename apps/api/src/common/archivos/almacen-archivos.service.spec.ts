import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../config/env.validation.js';
import { AlmacenArchivosService } from './almacen-archivos.service.js';

const EMPRESA_ID = '11111111-1111-4111-8111-111111111111';
const OTRA_EMPRESA_ID = '22222222-2222-4222-8222-222222222222';

function mockConfig(valores: Record<string, unknown>): ConfigService<Env, true> {
  return {
    get: vi.fn((clave: string) => valores[clave]),
  } as unknown as ConfigService<Env, true>;
}

describe('AlmacenArchivosService', () => {
  let tmpDir: string;
  let privDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'a360-archivos-'));
    privDir = await mkdtemp(join(tmpdir(), 'a360-priv-'));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(tmpDir, { recursive: true, force: true });
    await rm(privDir, { recursive: true, force: true });
  });

  describe('modo carpeta local (sin S3)', () => {
    it('guarda, lee por URL y borra archivos públicos y privados', async () => {
      const svc = new AlmacenArchivosService(
        mockConfig({
          PORT: 4000,
          ARCHIVOS_DIR: tmpDir,
          ARCHIVOS_PRIVADOS_DIR: privDir,
          ARCHIVOS_URL_PUBLICA: 'http://localhost:4000/archivos',
        }),
      );

      const contenido = Buffer.from('imagen-webp');
      const { url, clave } = await svc.guardar(EMPRESA_ID, contenido, 'webp');
      expect(url).toBe(`http://localhost:4000/archivos/${clave}`);
      expect(await svc.leerDeUrl(EMPRESA_ID, url)).toEqual(contenido);
      expect(await svc.leerDeUrl(OTRA_EMPRESA_ID, url)).toBeNull();
      expect(await svc.leerDeUrl(EMPRESA_ID, 'http://localhost:4000/archivos/../../etc/passwd')).toBeNull();

      await svc.borrar(clave);
      expect(await svc.leerDeUrl(EMPRESA_ID, url)).toBeNull();

      const privContenido = Buffer.from('pdf-privado');
      const clavePriv = await svc.guardarPrivado(EMPRESA_ID, privContenido, 'pdf');
      expect(await svc.leerPrivado(EMPRESA_ID, clavePriv)).toEqual(privContenido);
      expect(await svc.leerPrivado(OTRA_EMPRESA_ID, clavePriv)).toBeNull();

      await svc.borrarPrivado(EMPRESA_ID, clavePriv);
      expect(await svc.leerPrivado(EMPRESA_ID, clavePriv)).toBeNull();
    });
  });

  describe('modo S3 / MinIO', () => {
    const configS3 = () =>
      mockConfig({
        PORT: 4000,
        ARCHIVOS_DIR: tmpDir,
        ARCHIVOS_PRIVADOS_DIR: privDir,
        ARCHIVOS_URL_PUBLICA: 'https://storage.example.com',
        S3_ENDPOINT: 'http://localhost:9000',
        S3_REGION: 'us-east-1',
        S3_BUCKET: 'publico',
        S3_BUCKET_PRIVADOS: 'privado',
        S3_ACCESS_KEY: 'minio-key',
        S3_SECRET_KEY: 'minio-secret',
      });

    it('sube con PutObjectCommand, lee con GetObjectCommand y borra con DeleteObjectCommand', async () => {
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockImplementation(async (cmd: unknown) => {
        if (cmd instanceof GetObjectCommand) {
          return {
            Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
          } as never;
        }
        return {} as never;
      });

      const svc = new AlmacenArchivosService(configS3());
      const { url, clave } = await svc.guardar(EMPRESA_ID, Buffer.from([1, 2, 3]), 'webp');
      expect(url).toBe(`https://storage.example.com/${clave}`);
      expect(sendSpy).toHaveBeenCalledWith(expect.any(PutObjectCommand));

      const putCmd = sendSpy.mock.calls[0]?.[0] as PutObjectCommand;
      expect(putCmd.input).toMatchObject({
        Bucket: 'publico',
        Key: clave,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=2592000, immutable',
      });

      const leido = await svc.leerDeUrl(EMPRESA_ID, url);
      expect(leido).toEqual(Buffer.from([1, 2, 3]));
      expect(sendSpy).toHaveBeenCalledWith(expect.any(GetObjectCommand));

      await svc.borrar(clave);
      expect(sendSpy).toHaveBeenCalledWith(expect.any(DeleteObjectCommand));
    });

    it('hace fallback a carpeta local si GetObjectCommand falla en S3', async () => {
      vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(new Error('NoSuchKey'));
      const svc = new AlmacenArchivosService(configS3());
      const uuid = '33333333-3333-4333-8333-333333333333';
      const clave = `${EMPRESA_ID}/${uuid}.webp`;
      await rm(join(tmpDir, EMPRESA_ID), { recursive: true, force: true });
      const { mkdir } = await import('node:fs/promises');
      await mkdir(join(tmpDir, EMPRESA_ID), { recursive: true });
      await writeFile(join(tmpDir, clave), Buffer.from('local-legacy'));

      const leido = await svc.leerDeUrl(EMPRESA_ID, `https://storage.example.com/${clave}`);
      expect(leido).toEqual(Buffer.from('local-legacy'));
    });

    it('borrarEmpresa elimina prefijos paginados en bucket público y privado', async () => {
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockImplementation(async (cmd: unknown) => {
        if (cmd instanceof ListObjectsV2Command) {
          return {
            Contents: [{ Key: `${EMPRESA_ID}/a.webp` }],
            IsTruncated: false,
          } as never;
        }
        return {} as never;
      });

      const svc = new AlmacenArchivosService(configS3());
      await svc.borrarEmpresa(EMPRESA_ID);

      const listCalls = sendSpy.mock.calls.filter(([c]) => c instanceof ListObjectsV2Command);
      const delCalls = sendSpy.mock.calls.filter(([c]) => c instanceof DeleteObjectsCommand);
      expect(listCalls).toHaveLength(2);
      expect(delCalls).toHaveLength(2);
    });
  });
});
