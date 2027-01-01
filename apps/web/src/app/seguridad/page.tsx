import type { Metadata } from "next";
import { PaginaLegal, Seccion } from "@/components/shared/pagina-legal";

export const metadata: Metadata = {
  title: "Seguridad y Confianza · Analítica 360",
  description: "Cómo protegemos los datos de tu negocio: aislamiento por empresa, cifrado, respaldos, auditoría y cumplimiento de la Ley 25.326.",
};

const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_CONTACT;

export default function Page() {
  return (
    <PaginaLegal titulo="Centro de Seguridad y Confianza" version="Actualizado · Analítica 360">
      <Seccion titulo="Aislamiento estricto por empresa">
        Cada negocio opera en un entorno aislado mediante identificador de empresa verificado en cada consulta del servidor. Ningún usuario ni integración puede acceder a ventas, clientes o stock de
        otra cuenta. Los roles (Dueño, Operador y Contador de solo lectura) restringen qué puede ver y hacer cada integrante del equipo.
      </Seccion>
      <Seccion titulo="Cifrado en tránsito y de credenciales">
        Toda la comunicación entre tu navegador o celular y nuestros servidores viaja cifrada por HTTPS/TLS. Las credenciales sensibles que conectás (por ejemplo facturación electrónica ARCA o
        correos) se almacenan cifradas en base de datos y nunca vuelven a exponerse en texto plano.
      </Seccion>
      <Seccion titulo="Control de acceso y autenticación">
        La gestión de sesiones, contraseñas y verificación en dos pasos (2FA) está delegada en Clerk, con validación de tokens JWT en cada petición a la API, encabezados estrictos de seguridad
        (CSP, HSTS, X-Frame-Options) y límites de tasa ante intentos repetidos.
      </Seccion>
      <Seccion titulo="Respaldos y continuidad">
        Realizamos copias de seguridad automáticas diarias de la base de datos y almacenamiento dedicado para archivos e imágenes, con posibilidad de exportar tu historial comercial completo en formato
        abierto en cualquier momento desde Configuración.
      </Seccion>
      <Seccion titulo="Auditoría de cambios">
        Cada operación relevante (ajustes de precios, anulaciones, cambios de permisos y movimientos) deja registro con usuario, fecha, hora y estado anterior/posterior para trazabilidad interna del
        dueño y su contador.
      </Seccion>
      <Seccion titulo="Cumplimiento Ley 25.326">
        Tratamos los datos conforme a la Ley 25.326 de Protección de Datos Personales de la República Argentina. Tus datos son tuyos: no los vendemos, no los usamos para publicidad y podés solicitar
        su exportación o eliminación definitiva desde la app o por nuestros canales de contacto.
      </Seccion>
      <Seccion titulo="Reportar un incidente o consultar">
        {WHATSAPP ? (
          <a className="underline" href={`https://wa.me/${WHATSAPP}`}>
            WhatsApp +{WHATSAPP}
          </a>
        ) : (
          "Desde la sección Soporte dentro de la app."
        )}
      </Seccion>
    </PaginaLegal>
  );
}
