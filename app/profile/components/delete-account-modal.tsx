'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-fields';
import { StepBar } from '@/components/ui/step-bar';
import { formatCOP } from '@/lib/utils/format';
import { useDeleteAccount } from '../hooks/use-delete-account';

/**
 * «Eliminar mi cuenta»: qué pasa, la contraseña, el código del correo y el
 * resultado. Con saldo a favor no se elimina todavía: queda la solicitud y
 * MercaMesa le devuelve el dinero primero.
 */
export function DeleteAccountModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { status, result, loading, error, cooldownSeconds, loadStatus, requestCode, confirm, leave, reset } =
    useDeleteAccount();

  // 0 qué pasa · 1 contraseña · 2 código
  const [paso, setPaso] = useState(0);
  const [clave, setClave] = useState('');
  const [codigo, setCodigo] = useState('');
  const [verClave, setVerClave] = useState(false);

  useEffect(() => {
    if (isOpen) loadStatus();
  }, [isOpen, loadStatus]);

  const cerrar = () => {
    // Con la cuenta ya eliminada o en proceso, cerrar es salir.
    if (result) {
      leave();
      return;
    }
    setPaso(0);
    setClave('');
    setCodigo('');
    setVerClave(false);
    reset();
    onClose();
  };

  const saldo = status?.balance ?? 0;

  return (
    <Modal isOpen={isOpen} onClose={cerrar} title="Eliminar mi cuenta" maxWidth="max-w-md">
      <div className="p-6 sm:p-8">
        {error && <div className="mb-5 rounded-2xl bg-rl p-4 text-sm font-medium text-r">{error}</div>}

        {result ? (
          <div className="py-2 text-center">
            <CheckCircle2 className="mx-auto mb-5 h-14 w-14 text-mm-g" />
            {result.kind === 'requested' ? (
              <>
                <h3 className="mb-3 font-display text-2xl text-mm-g">Recibimos tu solicitud</h3>
                <p className="mb-8 text-sm leading-relaxed text-mm-txs">
                  Te devolveremos tus <span className="font-bold text-mm-g">{formatCOP(result.balance)}</span> de saldo a
                  favor: te contactaremos por correo o por teléfono para enviártelos. Cuando te los devolvamos,
                  eliminamos tu cuenta y te avisamos por correo. Mientras tanto tu cuenta queda inactiva.
                </p>
              </>
            ) : (
              <>
                <h3 className="mb-3 font-display text-2xl text-mm-g">Tu cuenta fue eliminada</h3>
                <p className="mb-8 text-sm leading-relaxed text-mm-txs">
                  Borramos tus datos personales. Si quieres volver, puedes crear una cuenta nueva con el mismo correo.
                </p>
              </>
            )}
            <Button size="lg" className="w-full" onClick={leave}>
              Salir
            </Button>
          </div>
        ) : (
          <>
            <StepBar step={paso} total={3} />

            {paso === 0 && (
              <div className="space-y-4 text-sm leading-relaxed text-mm-txs">
                <p>
                  Al eliminar tu cuenta <span className="font-bold text-mm-g">borramos tus datos personales</span>: nombre,
                  teléfono, direcciones, listas y favoritos. No vas a poder volver a entrar con ella.
                </p>
                <p>
                  Por ley conservamos tus pedidos y facturas, sin tus datos, por si una auditoría los pide.
                </p>
                {saldo > 0 && (
                  <p className="rounded-2xl bg-warnl p-4 text-warn">
                    Tienes <span className="font-bold">{formatCOP(saldo)}</span> de saldo a favor. Antes de eliminar tu
                    cuenta te lo devolvemos en dinero: te contactaremos por correo o por teléfono para enviártelo.
                  </p>
                )}
                {status?.block && <p className="rounded-2xl bg-rl p-4 font-medium text-r">{status.block.message}</p>}

                <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                  <Button variant="outline" onClick={cerrar}>
                    Cancelar
                  </Button>
                  <Button
                    variant="danger"
                    disabled={!status || !!status.block}
                    loading={loading && !status}
                    onClick={() => setPaso(1)}
                  >
                    Continuar
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {paso === 1 && (
              <form
                className="space-y-5"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await requestCode(clave)) setPaso(2);
                }}
              >
                <p className="text-sm text-mm-txs">Confirma tu contraseña y te enviaremos un código a tu correo.</p>
                <div className="relative">
                  <Input
                    label="Contraseña"
                    type={verClave ? 'text' : 'password'}
                    value={clave}
                    onChange={(e) => setClave(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    autoFocus
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setVerClave(!verClave)}
                    aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-4 top-10 text-mm-txw transition-colors hover:text-mm-g"
                  >
                    {verClave ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <Button type="submit" className="w-full" loading={loading}>
                  Enviarme el código
                </Button>
                <button
                  type="button"
                  onClick={() => setPaso(0)}
                  className="w-full text-center text-sm font-medium text-mm-txs hover:underline"
                >
                  Volver
                </button>
              </form>
            )}

            {paso === 2 && (
              <form
                className="space-y-5"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await confirm(codigo);
                }}
              >
                <p className="text-sm text-mm-txs">
                  Escribe el código de 6 dígitos que te enviamos.{' '}
                  {saldo > 0
                    ? 'Quedará tu solicitud y te devolveremos tu saldo antes de eliminar la cuenta.'
                    : 'Al confirmar, tu cuenta se elimina de inmediato.'}
                </p>
                <Input
                  label="Código de 6 dígitos"
                  inputMode="numeric"
                  maxLength={6}
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="text-center text-2xl tracking-[0.5em]"
                  autoFocus
                  required
                />
                <Button type="submit" variant="danger" className="w-full" loading={loading} disabled={codigo.length !== 6}>
                  {saldo > 0 ? 'Pedir la eliminación' : 'Eliminar mi cuenta'}
                </Button>
                <div className="flex items-center justify-between text-sm">
                  <button type="button" onClick={() => setPaso(1)} className="font-medium text-mm-txs hover:underline">
                    Volver
                  </button>
                  <button
                    type="button"
                    onClick={() => requestCode(clave)}
                    disabled={cooldownSeconds > 0 || loading}
                    className="font-medium text-mm-g hover:underline disabled:cursor-not-allowed disabled:text-mm-txw disabled:no-underline"
                  >
                    {cooldownSeconds > 0 ? `Reenviar en ${cooldownSeconds}s` : 'Reenviar código'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
