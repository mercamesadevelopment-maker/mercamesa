import { getResendApiKey, getResendFromEmail } from '@/lib/env';

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  // Simulacro para la base local: el correo no sale, se escribe en la consola
  // del servidor. Ahí queda a la vista el código de ingreso de un administrador
  // sin depender de la bandeja de nadie, y ninguna prueba le escribe a un
  // usuario real copiado de producción.
  if (process.env.EMAIL_DRY_RUN === 'true') {
    const texto = html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    console.info(`[correo simulado] Para: ${to} | Asunto: ${subject}\n${texto}`);
    return { id: 'simulado' };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getResendApiKey()}`,
    },
    body: JSON.stringify({
      from: getResendFromEmail(),
      to,
      subject,
      html,
    }),
  });

  const result = await res.json();

  if (!res.ok) {
    throw new Error(result.message || 'Failed to send email via Resend');
  }

  return result;
}

/**
 * El molde de todos los correos.
 *
 * Estaba copiado entero en cada plantilla —los mismos 15 estilos, la misma
 * cabecera, el mismo pie— y con cada aviso nuevo se copiaba otra vez. Cambiar un
 * color obligaba a acordarse de todas; en la práctica, se desincronizaban.
 *
 * Lo único que de verdad cambia entre un correo y otro es el título, el
 * encabezado y los párrafos.
 */
function plantilla({
  title,
  heading,
  body,
}: {
  /** Lo que se ve en la pestaña y en la vista previa del cliente de correo. */
  title: string;
  heading: string;
  /** Contenido ya en HTML: párrafos `.text`, el bloque `.code`, lo que haga falta. */
  body: string;
}) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${title} - Mercamesa</title>
      <style>
        body { font-family: Arial, sans-serif; background-color: #F7F5EE; color: #10261E; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 4px 20px rgba(26, 51, 8, 0.08); border: 1px solid #E2E6DD; }
        .header { background-color: #0E3B2F; padding: 40px 20px; text-align: center; }
        .content { padding: 40px 30px; text-align: center; }
        .title { font-family: Georgia, serif; font-size: 26px; color: #0E3B2F; margin-top: 0; margin-bottom: 20px; font-weight: bold; }
        .text { font-size: 16px; line-height: 1.6; color: #3D4D2E; margin-bottom: 24px; }
        .code { display: inline-block; font-size: 36px; letter-spacing: 8px; font-weight: bold; color: #0E3B2F; background-color: #EEF2E8; border: 1px solid #E2E6DD; border-radius: 16px; padding: 16px 24px; margin-bottom: 24px; }
        .highlight { font-weight: bold; color: #0E3B2F; }
        .footer { background-color: #EEF2E8; padding: 24px; text-align: center; font-size: 12px; color: #6A7C74; border-top: 1px solid #E2E6DD; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <span style="color:#ffffff;font-family:Georgia,serif;font-size:22px;font-weight:bold;">MercaMesa</span>
        </div>
        <div class="content">
          <h2 class="title">${heading}</h2>
          ${body}
        </div>
        <div class="footer">
          <p>&copy; 2026 Mercamesa. Todos los derechos reservados.<br>Conectando el campo y la ciudad.</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

/**
 * La fecha y hora en Colombia, para los avisos de seguridad. Sin ella, «tu
 * contraseña cambió» no le sirve a quien necesita decidir si fue él: lo que
 * responde esa pregunta es *cuándo*.
 */
function momentoEnColombia(): string {
  return new Date().toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'long',
    timeStyle: 'short',
  });
}

// ---------------------------------------------------------------------------
// Códigos
// ---------------------------------------------------------------------------

export function passwordResetCodeEmail(code: string) {
  return plantilla({
    title: 'Recupera tu contraseña',
    heading: 'Recupera tu contraseña',
    body: `
      <p class="text">Usa este código para continuar con la recuperación de tu contraseña. Vence en 10 minutos.</p>
      <div class="code">${code}</div>
      <p class="text">Si tú no solicitaste este código, puedes ignorar este correo.</p>
    `,
  });
}

export function emailChangeCodeEmail(code: string) {
  return plantilla({
    title: 'Confirma tu nuevo correo',
    heading: 'Confirma tu nuevo correo',
    body: `
      <p class="text">Usa este código para confirmar que este es tu nuevo correo en MercaMesa. Vence en 10 minutos.</p>
      <div class="code">${code}</div>
      <p class="text">Si tú no solicitaste este cambio, puedes ignorar este correo.</p>
    `,
  });
}

export function passwordChangeCodeEmail(code: string) {
  return plantilla({
    title: 'Confirma el cambio de contraseña',
    heading: 'Confirma el cambio de contraseña',
    body: `
      <p class="text">Usa este código para confirmar que eres tú quien está cambiando la contraseña. Vence en 10 minutos.</p>
      <div class="code">${code}</div>
      <p class="text">Si <strong>no</strong> estás cambiando tu contraseña, alguien podría tener acceso a tu cuenta: no uses este código y cámbiala cuanto antes.</p>
    `,
  });
}

export function accountDeletionCodeEmail(code: string) {
  return plantilla({
    title: 'Confirma que quieres eliminar tu cuenta',
    heading: 'Confirma que quieres eliminar tu cuenta',
    body: `
      <p class="text">Usa este código para confirmar que eres tú quien está eliminando su cuenta de MercaMesa. Vence en 10 minutos.</p>
      <div class="code">${code}</div>
      <p class="text">Si <strong>no</strong> estás eliminando tu cuenta, alguien podría tener tu contraseña: no uses este código y cámbiala cuanto antes.</p>
    `,
  });
}

export function signupCodeEmail(code: string) {
  return plantilla({
    title: 'Confirma tu correo',
    heading: 'Confirma tu correo',
    body: `
      <p class="text">Usa este código para terminar de crear tu cuenta en MercaMesa. Vence en 10 minutos.</p>
      <div class="code">${code}</div>
      <p class="text">Si tú no estás creando una cuenta, puedes ignorar este correo.</p>
    `,
  });
}

/**
 * Alguien intentó registrarse con un correo que ya tiene cuenta.
 *
 * La pantalla de registro no puede decirlo —sería una forma de averiguar quién
 * está registrado—, así que quien se quedó esperando un código que nunca iba a
 * llegar se enteraba por este correo o por ninguno. Va sin código y sin ningún
 * enlace que cree sesión: es un aviso, no una vía de acceso.
 */
export function signupEmailAlreadyRegisteredEmail() {
  return plantilla({
    title: 'Ya tienes una cuenta en MercaMesa',
    heading: 'Ya tienes una cuenta',
    body: `
      <p class="text">Alguien intentó crear una cuenta en MercaMesa con este correo, y ya hay una registrada. No creamos ninguna cuenta nueva.</p>
      <p class="text"><strong>Si fuiste tú:</strong> no necesitas registrarte otra vez, solo inicia sesión. Si no recuerdas tu contraseña, usa la opción de recuperarla desde la pantalla de ingreso.</p>
      <p class="text">Fecha del intento: <span class="highlight">${momentoEnColombia()}</span></p>
      <p class="text">Si no fuiste tú, puedes ignorar este correo: tu cuenta sigue intacta y nadie tuvo acceso a ella.</p>
    `,
  });
}

export function adminLoginCodeEmail(code: string) {
  return plantilla({
    title: 'Tu código para ingresar',
    heading: 'Tu código para ingresar',
    body: `
      <p class="text">Usa este código para terminar de ingresar a MercaMesa. Vence en 10 minutos.</p>
      <div class="code">${code}</div>
      <p class="text">Fecha del intento: <span class="highlight">${momentoEnColombia()}</span></p>
      <p class="text">Si <strong>no</strong> estás ingresando, alguien más tiene tu contraseña: no uses este código y cámbiala de inmediato.</p>
    `,
  });
}

// ---------------------------------------------------------------------------
// Avisos
// ---------------------------------------------------------------------------

/** El nombre viene de la base y lo escribe la persona: no se mete crudo en el HTML. */
function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Al año sin usar la cuenta: si no vuelve en dos semanas, se cierra.
 *
 * Sin enlace, como los demás avisos: un enlace en un correo que pide «ingresa
 * para no perder tu cuenta» es justo lo que imita el phishing.
 */
export function inactivityNoticeEmail(nombre: string, cierre: Date) {
  const fecha = cierre.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long' });
  return plantilla({
    title: 'Tu cuenta será cerrada por inactividad',
    heading: 'Tu cuenta será cerrada por inactividad',
    body: `
      <p class="text">${escaparHtml(nombre)}, hace un año que no utilizas tu cuenta de MercaMesa.</p>
      <p class="text">Si no vuelves a ingresar antes del <span class="highlight">${fecha}</span>, cerraremos tu cuenta y eliminaremos los datos asociados, conservando la información de facturación y las transacciones realizadas, ya que estos registros no podrán ser eliminados.</p>
      <p class="text">Para conservarla, basta con que ingreses a MercaMesa con tu correo y tu contraseña.</p>
    `,
  });
}

/** La cuenta se cerró: qué se borró, qué se conserva y cómo volver. */
export function accountClosedEmail(nombre: string) {
  return plantilla({
    title: 'Cerramos tu cuenta',
    heading: 'Cerramos tu cuenta de MercaMesa',
    body: `
      <p class="text">${escaparHtml(nombre)}, como no ingresaste a tu cuenta después del aviso que te enviamos, la cerramos.</p>
      <p class="text">De acuerdo con nuestras políticas de uso de datos, anonimizamos y borramos tus datos, y dejamos solamente el registro mínimo para que las facturas y las transacciones se mantengan asociadas en caso de una auditoría.</p>
      <p class="text">Si quieres volver a MercaMesa, puedes crear una cuenta nueva con este mismo correo.</p>
    `,
  });
}

/** Pidió eliminar su cuenta y tiene saldo: primero se le devuelve. */
export function accountDeletionRequestedEmail(nombre: string, saldo: string) {
  return plantilla({
    title: 'Recibimos tu solicitud para eliminar tu cuenta',
    heading: 'Recibimos tu solicitud',
    body: `
      <p class="text">${escaparHtml(nombre)}, recibimos tu solicitud para eliminar tu cuenta de MercaMesa.</p>
      <p class="text">Tienes <span class="highlight">${saldo}</span> de saldo a favor. Antes de eliminar tu cuenta te lo devolvemos en dinero: te contactaremos por correo o por teléfono para enviártelo.</p>
      <p class="text">Mientras tanto tu cuenta queda inactiva. Cuando te devolvamos el dinero la eliminamos y te avisamos por este medio.</p>
      <p class="text">Si no fuiste tú, o cambiaste de opinión, escríbenos a soporte@mercamesa.com.</p>
    `,
  });
}

/** La cuenta se eliminó a pedido de la persona (con o sin saldo devuelto). */
export function accountDeletedEmail(nombre: string, saldoDevuelto: string | null) {
  return plantilla({
    title: 'Eliminamos tu cuenta',
    heading: 'Eliminamos tu cuenta de MercaMesa',
    body: `
      <p class="text">${escaparHtml(nombre)}, eliminamos tu cuenta como lo pediste.</p>
      ${saldoDevuelto ? `<p class="text">Te devolvimos <span class="highlight">${saldoDevuelto}</span>, el saldo a favor que tenías.</p>` : ''}
      <p class="text">De acuerdo con nuestras políticas de uso de datos, borramos tus datos personales y dejamos solamente el registro mínimo para que las facturas y las transacciones se mantengan asociadas en caso de una auditoría.</p>
      <p class="text">Si quieres volver a MercaMesa, puedes crear una cuenta nueva con este mismo correo.</p>
    `,
  });
}

export function emailChangeNotificationEmail(newEmail: string) {
  return plantilla({
    title: 'Solicitud de cambio de correo',
    heading: 'Se solicitó cambiar tu correo',
    body: `
      <p class="text">Alguien solicitó cambiar el correo de tu cuenta MercaMesa a <span class="highlight">${newEmail}</span>.</p>
      <p class="text">Fecha de la solicitud: <span class="highlight">${momentoEnColombia()}</span></p>
      <p class="text">Si fuiste tú, no necesitas hacer nada más. Si <strong>no</strong> reconoces esta solicitud, cambia tu contraseña de inmediato.</p>
    `,
  });
}

export function passwordChangedEmail() {
  return plantilla({
    title: 'Contraseña actualizada',
    heading: 'Tu contraseña fue actualizada',
    body: `
      <p class="text">Acabas de cambiar la contraseña de tu cuenta MercaMesa.</p>
      <p class="text">Fecha del cambio: <span class="highlight">${momentoEnColombia()}</span></p>
      <p class="text">Si <strong>no</strong> reconoces este cambio, alguien más podría tener acceso a tu cuenta: recupérala desde «¿Olvidaste tu contraseña?» cuanto antes.</p>
    `,
  });
}

export function emailChangeConfirmedEmail(newEmail: string, previousEmail?: string) {
  return plantilla({
    title: 'Correo actualizado',
    heading: 'Tu correo fue actualizado',
    body: `
      <p class="text">El correo de tu cuenta MercaMesa ahora es <span class="highlight">${newEmail}</span>.</p>
      ${previousEmail ? `<p class="text">Antes era <span class="highlight">${previousEmail}</span>.</p>` : ''}
      <p class="text">Fecha del cambio: <span class="highlight">${momentoEnColombia()}</span></p>
      <p class="text">Si <strong>no</strong> reconoces este cambio, recupera tu cuenta desde «¿Olvidaste tu contraseña?» cuanto antes.</p>
    `,
  });
}

export function legalDocumentUpdatedEmail(etiqueta: string, version: number, url: string) {
  return plantilla({
    title: `Se actualizó: ${etiqueta}`,
    heading: `Se actualizó: ${etiqueta}`,
    body: `
      <p class="text">Publicamos la versión <span class="highlight">${version}</span> de ${etiqueta.toLowerCase()}. Te lo contamos porque te afecta: al entrar a MercaMesa te pediremos aceptarla para poder seguir.</p>
      <p class="text">Fecha de la publicación: <span class="highlight">${momentoEnColombia()}</span></p>
      <p class="text">
        <a href="${url}" style="display:inline-block;background-color:#0E3B2F;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:16px;">Leer el documento</a>
      </p>
      <p class="text">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all;">${url}</span></p>
    `,
  });
}

/**
 * Invitación a administrar la plataforma.
 *
 * Va por Resend y no por el correo que manda Supabase con `inviteUserByEmail`
 * porque ese sale con la plantilla por defecto del proveedor, y sería el único
 * correo de MercaMesa que no se parece a los demás. El enlace es el propio de la
 * invitación (`invitationUrl`): el de Supabase vence a la hora.
 */
export function adminInvitationEmail(
  invitadoPor: string,
  rolEtiqueta: string,
  url: string,
  diasParaVencer: number
) {
  return plantilla({
    title: 'Te invitaron a administrar MercaMesa',
    heading: 'Te invitaron a administrar MercaMesa',
    body: `
      <p class="text"><span class="highlight">${invitadoPor}</span> te invitó a MercaMesa con el rol de <span class="highlight">${rolEtiqueta}</span>.</p>
      <p class="text">Para empezar, abre el enlace y define tu contraseña. La invitación vence en ${diasParaVencer} días.</p>
      <p class="text">
        <a href="${url}" style="display:inline-block;background-color:#0E3B2F;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:16px;">Aceptar la invitación</a>
      </p>
      <p class="text">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all;">${url}</span></p>
      <p class="text">Si no esperabas esta invitación, puedes ignorar este correo: sin abrir el enlace no se crea ninguna cuenta.</p>
    `,
  });
}

/**
 * Invitación al equipo de una plaza: patinador o logística.
 */
export function marketplaceStaffInvitationEmail(
  invitadoPor: string,
  plaza: string,
  rolEtiqueta: string,
  url: string,
  diasParaVencer: number
) {
  return plantilla({
    title: `Te invitaron a ${plaza} en MercaMesa`,
    heading: `Te invitaron a ${plaza}`,
    body: `
      <p class="text"><span class="highlight">${invitadoPor}</span> te invitó a MercaMesa como <span class="highlight">${rolEtiqueta}</span> de <span class="highlight">${plaza}</span>.</p>
      <p class="text">Para empezar, abre el enlace, define tu contraseña y completa tu nombre y teléfono. La invitación vence en ${diasParaVencer} días.</p>
      <p class="text">
        <a href="${url}" style="display:inline-block;background-color:#0E3B2F;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:16px;">Aceptar la invitación</a>
      </p>
      <p class="text">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all;">${url}</span></p>
      <p class="text">Si no esperabas esta invitación, puedes ignorar este correo: sin abrir el enlace no se crea ninguna cuenta.</p>
    `,
  });
}


/**
 * Invitación a ser miembro de una tienda, al invitar y al reenviar. El enlace
 * es el propio de la invitación (`invitationUrl`, `lib/auth/invite-link.ts`).
 */
export function storeInvitationEmail(
  storeName: string,
  rolEtiqueta: string,
  url: string,
  diasParaVencer: number
) {
  return plantilla({
    title: `Te invitaron a ${storeName} en MercaMesa`,
    heading: `Te invitaron a ${storeName}`,
    body: `
      <p class="text">Te invitaron a unirte a <span class="highlight">${storeName}</span> en MercaMesa con el rol de <span class="highlight">${rolEtiqueta}</span>.</p>
      <p class="text">Para empezar, abre el enlace y completa tus datos. La invitación vence en ${diasParaVencer} días; si te la reenvían, este mismo enlace sigue sirviendo.</p>
      <p class="text">
        <a href="${url}" style="display:inline-block;background-color:#0E3B2F;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:16px;">Aceptar la invitación</a>
      </p>
      <p class="text">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all;">${url}</span></p>
      <p class="text">Si no esperabas esta invitación, puedes ignorar este correo.</p>
    `,
  });
}

/**
 * Novedad en una PQRS: se radicó, respondió la tienda, se resolvió.
 *
 * Sin enlace a propósito: el caso se abre desde la plataforma con sesión
 * iniciada, y un enlace directo en un correo es justo lo que imita el phishing.
 */
export function pqrsUpdateEmail(code: string, heading: string, message: string) {
  return plantilla({
    title: heading,
    heading,
    body: `
      <p class="text">Caso <span class="highlight">${code}</span></p>
      <p class="text">${message}</p>
      <p class="text">Para ver el detalle y responder, entra a MercaMesa y abre la sección «PQRS».</p>
    `,
  });
}

/**
 * MercaMesa revisó la cuenta bancaria de un comercio: o corrigió un dato contra
 * el certificado, o le pide al comercio que la corrija (y mientras tanto no se le
 * paga).
 */
export function storeBankAccountReviewEmail(input: {
  kind: 'corrected' | 'correction_requested';
  storeName: string;
  detail: string;
  url: string;
}) {
  const comercio = escaparHtml(input.storeName);
  const detalle = escaparHtml(input.detail);
  const corregida = input.kind === 'corrected';
  return plantilla({
    title: corregida ? 'Corregimos un dato de tu cuenta bancaria' : 'Hay algo por corregir en tu cuenta bancaria',
    heading: corregida ? 'Corregimos un dato de tu cuenta bancaria' : 'Revisamos tu cuenta bancaria',
    body: `
      ${
        corregida
          ? `<p class="text">Revisamos la cuenta a la que le pagamos a <span class="highlight">${comercio}</span> y corregimos un dato contra tu certificado bancario:</p>
             <p class="text"><span class="highlight">${detalle}</span></p>
             <p class="text">Tu cuenta sigue verificada y los próximos pagos salen con el dato corregido. Si algo no coincide, escríbenos.</p>`
          : `<p class="text">Revisamos la cuenta a la que le pagamos a <span class="highlight">${comercio}</span> y encontramos algo por corregir:</p>
             <p class="text"><span class="highlight">${detalle}</span></p>
             <p class="text">Mientras no la corrijas no podemos pagarte. Entra a «Mi comercio» → «Datos bancarios» y registra los datos correctos.</p>`
      }
      <p class="text">
        <a href="${input.url}" style="display:inline-block;background-color:#0E3B2F;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:16px;">Ver mis datos bancarios</a>
      </p>
    `,
  });
}
