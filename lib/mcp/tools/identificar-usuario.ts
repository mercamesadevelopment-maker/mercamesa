import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { asBuyer } from '../buyer';
import { chatRole } from '../identity';
import { verifiedUserId } from '../request-identity';
import { ok } from '../result';
import { telefono } from './schemas';

export function registerIdentificarUsuario(server: McpServer) {
  server.registerTool(
    'identificar_usuario',
    {
      title: 'Identificar usuario',
      description:
        'Dice quién es la persona del teléfono: su nombre, su rol y sus comercios si es comerciante. Úsala al empezar la conversación. ' +
        '`perfil` es el rol para el chat: comprador, tendero (comerciante), logistica (recibe en la bahía de la plaza), patinador, administrador o contador; ' +
        'logística y patinador traen sus `plazas`. El domiciliario es de Pibox y no tiene cuenta en MercaMesa. ' +
        '`canal` es `chat_web` si escribe desde el chat dentro de MercaMesa (ya verificada: nunca le pidas el código) o `whatsapp`. ' +
        'Si responde NO_VERIFICADO, explícale que entre a su perfil en MercaMesa, toque «Verificar por WhatsApp» y te envíe el código ' +
        '(luego usa verificar_telefono). Si responde NO_IDENTIFICADO o AMBIGUO, no des datos de pedidos ni de casos y ofrece hablar con una persona.',
      inputSchema: z.object({ telefono }),
      annotations: { readOnlyHint: true },
    },
    async ({ telefono: phone }) =>
      asBuyer(phone, async ({ user }) =>
        ok({
          nombre: user.fullName,
          rol: user.role,
          perfil: chatRole(user.role),
          tiendas: user.stores.map((s) => s.name),
          plazas: user.marketplaces.map((m) => ({ nombre: m.name, como: chatRole(m.role) })),
          canal: verifiedUserId() ? 'chat_web' : 'whatsapp',
        })
      )
  );
}
