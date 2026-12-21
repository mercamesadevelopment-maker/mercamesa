'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Users, Search, Loader2, KeyRound, LogOut, Store as StoreIcon, UserX, Ban, UserCheck, UserPlus, X,
  FileCheck2, FileClock, Download, Phone,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table } from '@/components/ui/table/components/Table';
import { useTable } from '@/components/ui/table/hooks/useTable';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { useAdminUsers, type AdminUser } from './hooks/use-admin-users';
import { useAdminInvitations } from './hooks/use-admin-invitations';
import { DeactivateUserModal } from './components/DeactivateUserModal';
import { InviteAdminModal, type RolInvitable } from './components/InviteAdminModal';
import { LegalAcceptanceModal } from './components/LegalAcceptanceModal';
import { timeAgo, fechaCorta, fechaCompleta } from '@/lib/dates/relative-time';
import type { PeriodoInactivacion } from '@/lib/auth/deactivation';
import { formatPhone } from '@/lib/phone/phone';
import { formatCOP } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import { matchesPhoneFilter, PHONE_FILTERS, PHONE_FILTER_LABEL, type PhoneFilter } from '@/lib/users/user-filters';
import { exportUsersWorkbook } from './services/users-export.service';

/** Solo los dígitos: «300 123» encuentra `+573001234567`. */
const soloDigitos = (s: string) => s.replace(/\D/g, '');

/** Inactivar no entra acá: pide motivo y periodo, y va en su propio modal. */
type ActionKind = 'reset' | 'revoke' | 'anonymize' | 'reactivate';
type PendingAction = { user: AdminUser; kind: ActionKind } | null;

/**
 * Una fecha de auditoría. Muestra lo relativo, que es lo que se lee de un
 * vistazo, y deja el momento exacto en el `title` para cuando haga falta
 * precisión. Cuando no hay fecha, dice por qué no la hay en vez de un guion.
 */
function FechaAuditoria({
  etiqueta,
  valor,
  vacio,
}: {
  etiqueta: string;
  valor: string | null;
  vacio: string;
}) {
  return (
    <p className="text-mm-txs">
      <span className="text-mm-txw">{etiqueta}: </span>
      {valor ? (
        <span title={fechaCompleta(valor)}>{timeAgo(valor)}</span>
      ) : (
        <span className="text-mm-txw italic">{vacio}</span>
      )}
    </p>
  );
}

export default function AdminUsersPage() {
  const {
    users, documentosPublicados, loading, error, fetchUsers,
    sendPasswordReset, revokeSessions, anonymizeUser, getUserCredit, deactivateUser, reactivateUser,
  } = useAdminUsers();

  const { invitations, fetchInvitations, inviteAdmin, cancelInvitation } = useAdminInvitations();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [phoneFilter, setPhoneFilter] = useState<PhoneFilter>('');
  const [pending, setPending] = useState<PendingAction>(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [inactivando, setInactivando] = useState<AdminUser | null>(null);
  const [invitando, setInvitando] = useState(false);
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [viendoConstancia, setViendoConstancia] = useState<AdminUser | null>(null);
  const [exportando, setExportando] = useState(false);
  // Suprimir con saldo a favor: primero se registra la devolución del dinero.
  const [anonSaldo, setAnonSaldo] = useState<number | null>(null);
  const [anonRef, setAnonRef] = useState('');
  const [anonRefError, setAnonRefError] = useState(false);

  useEffect(() => {
    fetchUsers();
    fetchInvitations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // El buscador y el filtro se aplican en memoria: son 21 usuarios hoy y no
  // vale la pena un viaje al servidor por cada tecla.
  const roles = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach((u) => { if (u.role) map.set(u.role.id, u.role.label); });
    return Array.from(map, ([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [users]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const digitos = soloDigitos(term);
    return users.filter((u) => {
      if (roleFilter && u.role?.id !== roleFilter) return false;
      if (soloPendientes && u.legal.pendingCount === 0) return false;
      if (!matchesPhoneFilter(u, phoneFilter)) return false;
      if (!term) return true;
      return (
        (u.fullName || '').toLowerCase().includes(term) ||
        (u.email || '').toLowerCase().includes(term) ||
        // Desde 3 dígitos: con menos, casi cualquier número coincide.
        (digitos.length >= 3 && soloDigitos(u.phone || '').includes(digitos))
      );
    });
  }, [users, search, roleFilter, soloPendientes, phoneFilter]);

  // Se pagina en memoria lo ya filtrado; el Excel exporta todo `filtered`.
  const { page, setPage, rowsPerPage, setRowsPerPage, paginatedData, totalPages } = useTable({
    initialData: filtered,
    initialRowsPerPage: 25,
  });

  // Con otro filtro la lista cambia: quedarse en la página 4 de una lista de una
  // sola mostraría la tabla vacía.
  useEffect(() => {
    setPage(1);
  }, [search, roleFilter, soloPendientes, phoneFilter, setPage]);

  const exportar = async () => {
    setExportando(true);
    try {
      await exportUsersWorkbook(filtered);
    } catch (e: unknown) {
      setNotice({
        title: 'No se pudo exportar',
        message: e instanceof Error ? e.message : 'No se pudo generar el Excel.',
      });
    } finally {
      setExportando(false);
    }
  };

  useEffect(() => {
    if (pending?.kind !== 'anonymize') return;
    let vigente = true;
    setAnonSaldo(null);
    setAnonRef('');
    setAnonRefError(false);
    getUserCredit(pending.user.id)
      .then((saldo) => vigente && setAnonSaldo(saldo))
      // Si no se pudo leer, el servidor igual frena la supresión con saldo.
      .catch(() => vigente && setAnonSaldo(0));
    return () => {
      vigente = false;
    };
  }, [pending, getUserCredit]);

  const handleConfirm = async () => {
    if (!pending) return;
    // Sin saber todavía si tiene saldo, no se suprime.
    if (pending.kind === 'anonymize' && anonSaldo === null) return;
    if (pending.kind === 'anonymize' && (anonSaldo ?? 0) > 0 && !anonRef.trim()) {
      setAnonRefError(true);
      return;
    }
    setWorking(true);
    try {
      if (pending.kind === 'reset') {
        const message = await sendPasswordReset(pending.user.id);
        setNotice({ title: 'Código enviado', message });
      } else if (pending.kind === 'reactivate') {
        await reactivateUser(pending.user.id);
        setNotice({
          title: 'Cuenta reactivada',
          message: 'Ya puede volver a ingresar. Queda registrado que la reactivaste tú.',
        });
        await fetchUsers();
      } else if (pending.kind === 'anonymize') {
        await anonymizeUser(pending.user.id, (anonSaldo ?? 0) > 0 ? anonRef.trim() : undefined);
        setNotice({
          title: 'Datos suprimidos',
          message:
            ((anonSaldo ?? 0) > 0
              ? `Se registró la devolución de ${formatCOP(anonSaldo ?? 0)} y su saldo quedó en cero. `
              : '') +
            'Se borraron sus datos personales y su cuenta de acceso. Sus pedidos siguen ahí, ' +
            'sin nombre y con la dirección reducida a municipio y departamento.',
        });
        await fetchUsers();
      } else {
        const revoked = await revokeSessions(pending.user.id);
        setNotice({
          title: 'Sesiones cerradas',
          message:
            revoked > 0
              ? `Se cerraron ${revoked} ${revoked === 1 ? 'sesión' : 'sesiones'}. Ten en cuenta que el acceso ya emitido puede seguir activo hasta una hora, así que restablece también su contraseña.`
              : 'El usuario no tenía sesiones abiertas.',
        });
      }
      setPending(null);
    } catch (e: unknown) {
      setNotice({
        title: 'No se pudo completar',
        message: e instanceof Error ? e.message : 'Error inesperado',
      });
      setPending(null);
    } finally {
      setWorking(false);
    }
  };

  /**
   * Qué dice el diálogo según la acción. Extraído del JSX porque con tres
   * acciones el ternario anidado dejaba de leerse.
   */
  const CONFIRMACIONES: Record<ActionKind, {
    variant: 'danger' | 'warning' | 'info';
    title: string;
    confirmText: string;
    message: (u: AdminUser) => React.ReactNode;
  }> = {
    reset: {
      variant: 'info',
      title: 'Enviar código de recuperación',
      confirmText: 'Enviar código',
      message: (u) => (
        <>
          Le enviaremos un código de 6 dígitos a{' '}
          <span className="font-bold text-mm-g">{u.email}</span> para que él mismo
          defina su nueva contraseña.
          {'\n\n'}
          Tú no verás ni definirás la contraseña. La acción queda registrada.
        </>
      ),
    },
    revoke: {
      variant: 'danger',
      title: 'Cerrar todas sus sesiones',
      confirmText: 'Sí, cerrar sesiones',
      message: (u) => (
        <>
          Se cerrarán todas las sesiones de{' '}
          <span className="font-bold text-mm-g">{u.fullName || u.email}</span>{' '}
          y tendrá que volver a ingresar.
          {'\n\n'}
          Por sí solo esto no basta si sospechas suplantación: el acceso ya emitido puede durar
          hasta una hora, y quien tenga la contraseña puede volver a entrar. Restablece también
          su contraseña.
        </>
      ),
    },
    reactivate: {
      variant: 'info',
      title: 'Reactivar la cuenta',
      confirmText: 'Sí, reactivar',
      message: (u) => (
        <>
          <span className="font-bold text-mm-g">{u.fullName || u.email}</span> volverá a
          poder ingresar de inmediato, aunque su periodo de inactivación no haya terminado.
          {'\n\n'}
          {u.deactivation?.reason
            ? `Se había inactivado por: "${u.deactivation.reason}"`
            : 'No hay un motivo registrado para su inactivación.'}
        </>
      ),
    },
    anonymize: {
      variant: 'danger',
      title: 'Suprimir sus datos personales',
      confirmText:
        anonSaldo === null ? 'Revisando saldo…' : anonSaldo > 0 ? 'Registrar devolución y suprimir' : 'Sí, suprimir sus datos',
      message: (u) => (
        <>
          Vas a atender una solicitud de supresión de datos de{' '}
          <span className="font-bold text-mm-g">{u.fullName || u.email}</span>.
          {'\n\n'}
          <span className="font-bold">Se borra:</span> su nombre, correo, teléfono, documento,
          foto, direcciones guardadas, métodos de pago y su cuenta de acceso. En sus pedidos, la
          dirección queda reducida a municipio y departamento.
          {'\n\n'}
          <span className="font-bold">Se conserva:</span> sus pedidos y facturas —hay deber legal
          de conservarlos ante la DIAN— y la constancia de que aceptó los términos.
          {'\n\n'}
          No se puede deshacer, y la persona no podrá volver a entrar con ese correo (sí
          registrarse de cero). Queda registrado que lo hiciste tú.
          {(anonSaldo ?? 0) > 0 && (
            <>
              {'\n\n'}
              <span className="font-bold text-warn">
                Tiene {formatCOP(anonSaldo ?? 0)} de saldo a favor.
              </span>{' '}
              Antes de suprimir sus datos, devuélvele ese dinero y registra aquí la referencia de la transferencia:
              queda en Contabilidad → Devoluciones y su saldo pasa a cero.
              <label className="mt-3 block text-left">
                <span className="mb-1 block text-xs font-bold text-mm-g">Referencia de la devolución</span>
                <input
                  value={anonRef}
                  onChange={(e) => {
                    setAnonRef(e.target.value);
                    setAnonRefError(false);
                  }}
                  maxLength={120}
                  placeholder="Número o comprobante"
                  className={cn(
                    'w-full rounded-xl border bg-white px-3 py-2 text-sm text-mm-g outline-none focus:ring-2 focus:ring-mm-gll',
                    anonRefError ? 'border-r' : 'border-mm-crd'
                  )}
                />
                {anonRefError && (
                  <span className="mt-1 block text-xs font-medium text-r">Escribe la referencia de la devolución.</span>
                )}
              </label>
            </>
          )}
        </>
      ),
    },
  };

  const confirmacion = {
    variant: pending ? CONFIRMACIONES[pending.kind].variant : 'info' as const,
    title: pending ? CONFIRMACIONES[pending.kind].title : '',
    confirmText: pending ? CONFIRMACIONES[pending.kind].confirmText : '',
    message: pending ? CONFIRMACIONES[pending.kind].message(pending.user) : '',
  };

  const columns = [
    {
      key: 'fullName',
      label: 'Usuario',
      render: (u: AdminUser) =>
        u.anonymizedAt ? (
          // Ya no es una persona: es una fila que sostiene pedidos. Se dice así
          // en vez de mostrar el correo inventado como si fuera real.
          <div>
            <p className="font-bold text-mm-txw italic">Usuario eliminado</p>
            <p className="text-xs text-mm-txw" title={fechaCompleta(u.anonymizedAt)}>
              {u.closedForInactivity ? 'Cerrada por inactividad' : 'Datos suprimidos'}{' '}
              {timeAgo(u.anonymizedAt).toLowerCase()}
            </p>
          </div>
        ) : (
          <div>
            <p className="font-bold text-mm-g">{u.fullName || 'Sin nombre'}</p>
            <p className="text-xs text-mm-txw">{u.email}</p>
            {u.inactivityClosesAt && (
              <p className="text-[11px] font-bold text-amber-700" title={fechaCompleta(u.inactivityClosesAt)}>
                Aviso de cierre: se cierra el {fechaCorta(u.inactivityClosesAt)} si no vuelve
              </p>
            )}
          </div>
        ),
    },
    {
      key: 'phone',
      label: 'Teléfono',
      render: (u: AdminUser) => {
        if (u.anonymizedAt) return <span className="text-xs text-mm-txw">—</span>;
        const telefono = formatPhone(u.phone);
        if (!telefono) return <span className="text-xs italic text-mm-txw">Sin teléfono</span>;
        return (
          <div className="space-y-0.5 text-xs">
            <p className="flex items-center gap-1.5 whitespace-nowrap font-mono text-mm-txs">
              <Phone className="h-3.5 w-3.5 text-mm-txw" />
              {telefono}
            </p>
            {u.phoneVerifiedAt ? (
              <p className="text-[11px] font-bold text-mm-g" title={fechaCompleta(u.phoneVerifiedAt)}>
                Verificado
              </p>
            ) : (
              <p className="text-[11px] font-bold text-amber-700">Sin verificar</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'role',
      label: 'Rol',
      render: (u: AdminUser) => (
        <div className="space-y-1.5">
          {u.role ? <Badge>{u.role.label}</Badge> : <span className="text-xs text-mm-txw">Sin rol</span>}
          {/* Solo se anuncia lo inactivo. Marcar también lo activo llenaría la
              columna de una insignia que no dice nada: es el caso normal. */}
          {!u.isActive && !u.anonymizedAt && (
            <p
              className="text-[11px] font-bold text-r"
              title={
                u.deactivation
                  ? `Motivo: ${u.deactivation.reason}\nPor: ${u.deactivation.actorName || 'desconocido'}\nDesde: ${fechaCompleta(u.deactivation.createdAt)}`
                  : undefined
              }
            >
              Inactivo
              {u.deactivation?.until
                ? ` hasta ${fechaCorta(u.deactivation.until)}`
                : u.deactivation
                  ? ' indefinidamente'
                  : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'stores',
      label: 'Comercios',
      render: (u: AdminUser) =>
        u.stores.length === 0 ? (
          <span className="text-xs text-mm-txw">—</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-mm-txs">
            <StoreIcon className="h-3.5 w-3.5 text-mm-txw" />
            {u.stores.map((s) => s.name).join(', ')}
          </div>
        ),
    },
    {
      key: 'createdAt',
      label: 'Registro',
      render: (u: AdminUser) => (
        <span className="text-xs text-mm-txs" title={fechaCompleta(u.createdAt)}>
          {fechaCorta(u.createdAt)}
        </span>
      ),
    },
    {
      /**
       * La constancia de términos, como botón: el resumen se lee de un vistazo
       * y el detalle —qué documento, qué versión, desde qué IP— se abre.
       */
      key: 'terminos',
      label: 'Términos',
      render: (u: AdminUser) => {
        // Sin documentos publicados nadie puede haber aceptado nada: decir
        // "sin constancia" en las 25 filas se leería como un incumplimiento
        // general cuando lo que falta es publicar el documento.
        if (documentosPublicados === 0 && !u.legal.signupAcceptedAt) {
          return (
            <button
              type="button"
              onClick={() => setViendoConstancia(u)}
              className="text-left text-xs text-mm-txw italic hover:text-mm-g hover:underline"
            >
              Sin documentos publicados
            </button>
          );
        }

        const fecha = u.legal.lastAcceptedAt ?? u.legal.signupAcceptedAt;
        const pendientes = u.legal.pendingCount;

        return (
          <button
            type="button"
            onClick={() => setViendoConstancia(u)}
            className="flex flex-col items-start gap-0.5 text-left transition-colors hover:underline"
          >
            {fecha ? (
              <span
                className="flex items-center gap-1.5 text-xs font-bold text-mm-g"
                title={fechaCompleta(fecha)}
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                Aceptó {timeAgo(fecha).toLowerCase()}
              </span>
            ) : (
              <span className="text-xs italic text-mm-txw">Sin constancia</span>
            )}
            {pendientes > 0 && (
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700">
                <FileClock className="h-3 w-3" />
                Le {pendientes === 1 ? 'falta 1' : `faltan ${pendientes}`}
              </span>
            )}
          </button>
        );
      },
    },
    {
      // Las tres fechas de auditoría en una sola columna: por separado la tabla
      // quedaría con siete y en pantallas normales no cabría.
      key: 'actividad',
      label: 'Actividad',
      render: (u: AdminUser) => (
        <div className="space-y-0.5 text-xs">
          <FechaAuditoria etiqueta="Ingreso" valor={u.lastSignInAt} vacio="Nunca ha ingresado" />
          <FechaAuditoria etiqueta="Editado" valor={u.updatedAt} vacio="Sin cambios" />
          <FechaAuditoria etiqueta="Correo" valor={u.emailVerifiedAt} vacio="Sin verificar" />
        </div>
      ),
    },
  ];

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-mm-gbg text-mm-g">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-3xl font-display text-mm-g">Usuarios</h1>
            <p className="text-sm text-mm-txs">
              Todos los usuarios de la plataforma, sin importar su rol.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {/* Exporta lo que se ve: respeta el buscador y los filtros. */}
          <Button
            variant="outline"
            onClick={exportar}
            loading={exportando}
            disabled={loading || filtered.length === 0}
          >
            <Download className="mr-1.5 h-4 w-4" />
            Exportar Excel
          </Button>
          <Button onClick={() => setInvitando(true)}>
            <UserPlus className="mr-1.5 h-4 w-4" />
            Invitar administrador
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{error}</div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-grow">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mm-txw" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, correo o teléfono..."
            className="w-full rounded-2xl border border-mm-crd bg-white py-3 pl-12 pr-4 text-sm outline-none transition-all focus:border-mm-g"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="cursor-pointer rounded-2xl border border-mm-crd bg-white px-4 py-3 text-sm text-mm-g outline-none transition-all focus:border-mm-g"
        >
          <option value="">Todos los roles</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>{r.label}</option>
          ))}
        </select>

        <select
          aria-label="Teléfono"
          value={phoneFilter}
          onChange={(e) => setPhoneFilter(e.target.value as PhoneFilter)}
          className="cursor-pointer rounded-2xl border border-mm-crd bg-white px-4 py-3 text-sm text-mm-g outline-none transition-all focus:border-mm-g"
        >
          <option value="">Todos los teléfonos</option>
          {PHONE_FILTERS.map((f) => (
            <option key={f} value={f}>{PHONE_FILTER_LABEL[f]}</option>
          ))}
        </select>

        {/* Sin documentos publicados nadie puede estar pendiente, así que el
            filtro no tendría a quién dejar. */}
        <label
          className={`flex items-center gap-2 rounded-2xl border border-mm-crd bg-white px-4 py-3 text-sm whitespace-nowrap ${
            documentosPublicados === 0
              ? 'cursor-not-allowed text-mm-txw'
              : 'cursor-pointer text-mm-g'
          }`}
          title={
            documentosPublicados === 0
              ? 'Todavía no hay documentos legales publicados'
              : undefined
          }
        >
          <input
            type="checkbox"
            checked={soloPendientes}
            disabled={documentosPublicados === 0}
            onChange={(e) => setSoloPendientes(e.target.checked)}
            className="h-4 w-4 rounded border-mm-crd text-mm-g focus:ring-mm-g disabled:cursor-not-allowed"
          />
          Faltan por aceptar
        </label>
      </div>

      {!loading && (
        <p className="-mt-4 text-xs text-mm-txw">
          {filtered.length} {filtered.length === 1 ? 'usuario' : 'usuarios'}
          {filtered.length !== users.length && ` de ${users.length}`}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-mm-txw" />
        </div>
      ) : (
        <Table<AdminUser>
          data={paginatedData}
          columns={columns}
          getRowKey={(u) => u.id}
          page={page}
          totalPages={Math.max(1, totalPages)}
          onPageChange={setPage}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(n) => {
            setRowsPerPage(n);
            setPage(1);
          }}
          rowsPerPageOptions={[25, 50, 100]}
          emptyMessage="No se encontraron usuarios."
          actions={(u: AdminUser) =>
            // Sobre una fila ya anonimizada no hay nada que hacer: no tiene
            // cuenta a la que mandarle nada ni sesiones que cerrar.
            u.anonymizedAt ? (
              <span className="text-xs text-mm-txw italic">Sin acciones</span>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPending({ user: u, kind: 'reset' })}
                >
                  <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                  Restablecer clave
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPending({ user: u, kind: 'revoke' })}
                >
                  <LogOut className="mr-1.5 h-3.5 w-3.5" />
                  Cerrar sesiones
                </Button>
                {/* Quitar o devolver el acceso. El superadmin no aparece:
                    inactivarlo dejaría la plataforma sin quién la administre. */}
                {u.role?.name !== 'superadmin' &&
                  (u.isActive ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-amber-300 text-amber-700 hover:bg-amber-50"
                      onClick={() => setInactivando(u)}
                    >
                      <Ban className="mr-1.5 h-3.5 w-3.5" />
                      Inactivar
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPending({ user: u, kind: 'reactivate' })}
                    >
                      <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                      Reactivar
                    </Button>
                  ))}
                <Button
                  variant="outline"
                  size="sm"
                  className="border-r/40 text-r hover:bg-rl"
                  onClick={() => setPending({ user: u, kind: 'anonymize' })}
                >
                  <UserX className="mr-1.5 h-3.5 w-3.5" />
                  Suprimir datos
                </Button>
              </div>
            )
          }
        />
      )}

      {/* Las invitaciones van debajo de la tabla y no dentro: todavía no son
          usuarios —no tienen perfil, rol asignado ni sesión— y mezclarlas
          obligaría a la tabla a distinguir filas reales de promesas. */}
      {invitations.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-mm-g">
            Invitaciones pendientes ({invitations.length})
          </h2>
          <div className="divide-y divide-mm-crd/40 rounded-2xl border border-mm-crd bg-white">
            {invitations.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-mm-g">{i.email}</p>
                  <p className="text-xs text-mm-txw">
                    {i.roleLabel}
                    {i.invitedByName && ` · invitó ${i.invitedByName}`}
                    {' · '}
                    {i.expired ? (
                      <span className="font-bold text-r">venció</span>
                    ) : (
                      <span title={fechaCompleta(i.expiresAt)}>
                        vence {fechaCorta(i.expiresAt)}
                      </span>
                    )}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await cancelInvitation(i.id);
                    } catch (e: unknown) {
                      setNotice({
                        title: 'No se pudo cancelar',
                        message: e instanceof Error ? e.message : 'Error inesperado',
                      });
                    }
                  }}
                >
                  <X className="mr-1.5 h-3.5 w-3.5" />
                  Cancelar
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <DeactivateUserModal
        user={inactivando}
        onClose={() => setInactivando(null)}
        onConfirm={async (reason: string, period: PeriodoInactivacion) => {
          await deactivateUser(inactivando!.id, reason, period);
          setInactivando(null);
          setNotice({
            title: 'Cuenta inactivada',
            message:
              'Se le cerraron las sesiones y no podrá volver a entrar. Ten en cuenta que el ' +
              'acceso ya emitido puede tardar hasta una hora en caducar del todo.',
          });
          await fetchUsers();
        }}
      />

      <LegalAcceptanceModal
        user={viendoConstancia}
        onClose={() => setViendoConstancia(null)}
      />

      <InviteAdminModal
        isOpen={invitando}
        onClose={() => setInvitando(false)}
        onConfirm={async (email: string, roleName: RolInvitable) => {
          await inviteAdmin(email, roleName);
          setInvitando(false);
          setNotice({
            title: 'Invitación enviada',
            message: `Le mandamos a ${email} un enlace para definir su contraseña. Vence en 7 días.`,
          });
        }}
      />

      <ConfirmModal
        isOpen={!!pending}
        onClose={() => setPending(null)}
        onConfirm={handleConfirm}
        isLoading={working}
        variant={confirmacion.variant}
        title={confirmacion.title}
        confirmText={confirmacion.confirmText}
        message={confirmacion.message}
      />

      <ConfirmModal
        isOpen={!!notice}
        onClose={() => setNotice(null)}
        onConfirm={() => setNotice(null)}
        variant="info"
        hideCancel
        confirmText="Entendido"
        title={notice?.title || ''}
        message={notice?.message || ''}
      />
    </div>
  );
}
