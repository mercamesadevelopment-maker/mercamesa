import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { resolverPedido, verificarIntentosAbiertos } from '../_shared/zonapagos.ts'
import { armarInicioPago, montoACobrarCambio, montoACobrarOFallar } from '../_shared/zonapagos-cobro.ts'

serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { compraData } = await req.json()

    const idComercio = parseInt(Deno.env.get('ZONAPAGOS_ID_COMERCIO') || '0')
    const usuario = Deno.env.get('ZONAPAGOS_USUARIO')
    const clave = Deno.env.get('ZONAPAGOS_CLAVE')
    const codigoServicio = Deno.env.get('ZONAPAGOS_CODIGO_SERVICIO')
    const appUrl = Deno.env.get('ZONAPAGOS_APP_URL') || 'https://www.mercamesa.com'
    
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // El monto se lee de la orden, NO del cuerpo de la petición.
    //
    // Antes se cobraba `compraData.total`, que venía del navegador y no se
    // contrastaba contra nada: una petición armada a mano podía pagar $1 por un
    // pedido de $70.000. Es el mismo chequeo que ya hace `zonapagos-pago-token`.
    if (!compraData?.orderId) {
      throw new Error('orderId es requerido')
    }

    const authHeader = req.headers.get('Authorization') ?? ''
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user } } = await callerClient.auth.getUser()

    if (!user) {
      throw new Error('Usuario no autenticado')
    }

    // La diferencia del domicilio de un cambio de dirección: el pedido ya está
    // pagado, así que va por su propio camino (`cobrarCambio`).
    if (compraData.cambioId) {
      return await cobrarCambio(supabase, user.id, compraData, {
        idComercio, usuario, clave, codigoServicio, appUrl,
      }, corsHeaders)
    }

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, total, credit_applied, payable_until')
      .eq('id', compraData.orderId)
      .eq('buyer_id', user.id)
      .single()

    if (orderError || !order) {
      throw new Error('Orden no encontrada')
    }

    // Con el botón «Pagar» de «Mis órdenes» un pedido puede tener varios
    // intentos. Solo se abre uno nuevo si el pedido sigue pagable (pendiente,
    // sin pago aprobado y sin vencer, ver `public.payable_until`): si no, un
    // pedido ya pagado se podría cobrar dos veces.
    if (!order.payable_until || new Date(order.payable_until) <= new Date()) {
      throw new Error('Este pedido ya no se puede pagar. Revisa su estado en «Mis órdenes».')
    }

    // Antes de abrir otro intento se consultan en ZonaPagos los que siguen sin
    // resolver. Uno puede estar ya pagado sin que el pedido lo sepa todavía (el
    // comprador pagó y volvió a «Pagar» antes de que el banco confirmara), o
    // seguir en curso (un PSE esperando al banco) y terminar aprobado: abrir
    // otro encima arriesga cobrar dos veces.
    await verificarIntentosAbiertos(supabase, order.id)
    const estadoDelPedido = await resolverPedido(supabase, order.id)

    if (estadoDelPedido === 'approved') {
      throw new Error('Este pedido ya quedó pagado. Revisa su estado en «Mis órdenes».')
    }

    if (estadoDelPedido === 'processing') {
      throw new Error('Hay un pago de este pedido en proceso con tu banco. Espera unos minutos a que se confirme.')
    }

    // Lo que se cobra es el total menos el saldo a favor que el pedido tiene
    // apartado. Ese saldo es fijo desde que se creó el pedido, así que un
    // reintento cobra exactamente lo mismo que el primer intento.
    const amountToCharge = montoACobrarOFallar(order)

    // El JSON exacto que exige ZonaPagos, con el monto del pedido (no el del navegador).
    const zonapagosPayload = armarInicioPago(amountToCharge, compraData, {
      idComercio,
      usuario,
      clave,
      codigoServicio,
      appUrl,
    })

    const zonapagosResponse = await fetch('https://www.zonapagos.com/Apis_CicloPago/api/InicioPago', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(zonapagosPayload)
    })

    const result = await zonapagosResponse.json()

    // If payment initiation was successful, create the payment record
    const paymentUrl = result?.str_url || result?.url_pago || result?.str_url_pago;
    
    if (paymentUrl && compraData.orderId) {
      const { error: insertError } = await supabase
        .from('payments')
        .insert({
          order_id: compraData.orderId,
          provider: 'zonapagos',
          str_id_pago: compraData.idPago,
          status: 'pending',
          amount: amountToCharge,
          payment_url: paymentUrl,
        });
      
      if (insertError) {
        console.error('Error inserting payment record:', insertError);
        // We don't throw here to not block the user from paying, 
        // but it's important to log it.
      }
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})

/**
 * Abre el pago de la diferencia de un cambio de dirección
 * (`lib/orders/address-change.ts`). El monto sale del cambio guardado. Cuando
 * el pago se aprueba, el trigger `enqueue_siigo_invoice` lo pasa a
 * «por aplicar» y le encola su propia factura.
 */
async function cobrarCambio(
  supabase: any,
  userId: string,
  compraData: any,
  config: { idComercio: number; usuario?: string; clave?: string; codigoServicio?: string; appUrl: string },
  corsHeaders: Record<string, string>,
) {
  const leerCambio = async () => {
    const { data, error } = await supabase
      .from('order_address_changes')
      .select('id, order_id, buyer_id, status, difference')
      .eq('id', compraData.cambioId)
      .maybeSingle()
    if (error || !data || data.order_id !== compraData.orderId || data.buyer_id !== userId) {
      throw new Error('Cambio de dirección no encontrado')
    }
    return data
  }

  // Un intento anterior de esta misma diferencia puede estar ya pagado o en curso.
  await verificarIntentosAbiertos(supabase, compraData.orderId)
  const cambio = await leerCambio()

  const { data: enCurso } = await supabase
    .from('payments')
    .select('id')
    .eq('address_change_id', cambio.id)
    .eq('status', 'processing')
    .limit(1)
  if (enCurso && enCurso.length > 0) {
    throw new Error('Hay un pago de este cambio en proceso con tu banco. Espera unos minutos a que se confirme.')
  }

  const monto = montoACobrarCambio(cambio)
  const payload = armarInicioPago(
    monto,
    { ...compraData, descripcion: compraData.descripcion || 'Cambio de dirección MercaMesa' },
    config,
  )

  const respuesta = await fetch('https://www.zonapagos.com/Apis_CicloPago/api/InicioPago', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const result = await respuesta.json()
  const paymentUrl = result?.str_url || result?.url_pago || result?.str_url_pago

  if (paymentUrl) {
    const { error } = await supabase.from('payments').insert({
      order_id: compraData.orderId,
      address_change_id: cambio.id,
      provider: 'zonapagos',
      str_id_pago: compraData.idPago,
      status: 'pending',
      amount: monto,
      payment_url: paymentUrl,
    })
    if (error) console.error('Error inserting address change payment:', error)
  }

  return new Response(JSON.stringify(result), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status: 200,
  })
}
