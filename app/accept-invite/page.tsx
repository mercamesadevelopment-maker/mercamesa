'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, Mail, Lock, User, Phone, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/form-fields';
import { PhoneInput } from '@/components/ui/phone-input/PhoneInput';
import { WhatsappVerificationCard } from '@/features/phone-verification/components/WhatsappVerificationCard';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { useIdentificationTypes } from '@/features/auth/hooks/use-identification-types';
import { BrandLogo } from '@/components/ui/brand-logo';
import { MIN_INVITE_PASSWORD_LENGTH } from '@/lib/auth/password-rules';
import { acceptInvitation, getInvitation } from './services/accept-invite.service';
import { InvitationGate } from './components/InvitationGate';

export default function AcceptInvite() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [hasInvite, setHasInvite] = useState(false);
  const [storeName, setStoreName] = useState('');
  // Qué clase de invitación es. A un administrador no se le piden los datos de
  // facturación de una tienda, porque no va a facturar nada.
  const [esAdmin, setEsAdmin] = useState(false);
  const [roleLabel, setRoleLabel] = useState<string | null>(null);
  /** Invitación al equipo de una plaza (patinador o logística): su plaza. */
  const [plaza, setPlaza] = useState<string | null>(null);
  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);
  const [email, setEmail] = useState('');

  const { personTypes, loading: loadingTypes } = useIdentificationTypes();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [personTypeId, setPersonTypeId] = useState('');
  const [identificationTypeId, setIdentificationTypeId] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  // El token de la sesión que abrió el enlace, guardado en memoria. Si el
  // navegador pierde la cookie antes de enviar el formulario, la sesión del
  // cliente de Supabase (que vive en esa cookie) se pierde con ella; este token
  // sigue sirviendo una hora.
  const tokenDelEnlace = useRef<string | null>(null);
  // El token de la invitación del enlace del correo (`?invitacion=`). Mientras la
  // persona no toque «Aceptar invitación» no hay sesión: se muestra la puerta.
  const [invitacion, setInvitacion] = useState<string | null>(null);

  useEffect(() => {
    const checkInvitation = async () => {
      try {
        const supabase = createSupabaseBrowserClient();

        // Try getting existing session
        let { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          console.error('Error checking session:', sessionError);
        }

        // Explicitly parse from the URL hash fragment if present (implicit flow)
        const hash = window.location.hash;
        if (hash) {
          const params = new URLSearchParams(hash.substring(1));
          const access_token = params.get('access_token');
          const refresh_token = params.get('refresh_token');

          if (access_token && refresh_token) {
            console.log('Explicitly setting session from URL hash...');
            const { data: { session: newSession }, error: setError } = await supabase.auth.setSession({
              access_token,
              refresh_token
            });

            if (setError) {
              console.error('Error setting session from hash:', setError);
            } else {
              session = newSession;
            }
            tokenDelEnlace.current = session?.access_token ?? access_token;
          }
        }
        if (!tokenDelEnlace.current) tokenDelEnlace.current = session?.access_token ?? null;

        const result = await getInvitation(tokenDelEnlace.current);

        if (result.authenticated) {
          setAuthenticated(true);
          setEmail(result.email ?? '');
          if (result.hasInvite) {
            setHasInvite(true);
            setStoreName(result.storeName ?? '');
            // El equipo de una plaza usa el mismo formulario corto del admin.
            setEsAdmin(result.invitationType === 'admin' || result.invitationType === 'marketplace_member');
            setPlaza(result.invitationType === 'marketplace_member' ? result.marketplaceName ?? 'la plaza' : null);
            setRoleLabel(result.roleLabel ?? null);
          }
        } else {
          console.log('API verification response:', result);
        }
      } catch (err) {
        console.error('Error checking invitation:', err);
      } finally {
        setChecking(false);
      }
    };

    // Con el enlace propio del correo y todavía sin volver de Supabase, primero
    // la puerta: el enlace de acceso se genera al aceptar (`InvitationGate`).
    const token = new URLSearchParams(window.location.search).get('invitacion');
    if (token && !window.location.hash.includes('access_token')) {
      setInvitacion(token);
      setChecking(false);
      return;
    }

    checkInvitation();
  }, []);

  // El primero de la lista queda preseleccionado, igual que en el registro de
  // comprador.
  useEffect(() => {
    if (!personTypeId && personTypes.length > 0) {
      setPersonTypeId(personTypes[0].id);
    }
  }, [personTypes, personTypeId]);

  const personType = personTypes.find((p) => p.id === personTypeId) ?? null;
  const identificationOptions = personType?.identification_types ?? [];

  // Al cambiar el tipo de persona, una identificación ya elegida puede dejar de
  // ser válida (Natural con NIT). Se limpia en vez de dejar la combinación mala.
  useEffect(() => {
    if (identificationTypeId && !identificationOptions.some((t) => t.id === identificationTypeId)) {
      setIdentificationTypeId('');
    }
  }, [identificationOptions, identificationTypeId]);

  // Qué campos de nombre se piden lo dice el catálogo, no un `if` sobre
  // "jurídica": "Establecimiento de comercio" también lleva razón social.
  const requiresBusinessName = personType?.requires_business_name ?? false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!phone.trim() || !password || !confirmPassword) {
      setError('Por favor completa todos los campos.');
      return;
    }

    if (!esAdmin && (!personTypeId || !identificationTypeId || !documentNumber.trim())) {
      setError('Selecciona el tipo de persona, el tipo de identificación y escribe el número.');
      return;
    }

    if (esAdmin) {
      if (!fullName.trim()) {
        setError('Por favor completa todos los campos.');
        return;
      }
    } else if (requiresBusinessName) {
      if (!businessName.trim() || !contactName.trim()) {
        setError('La razón social y el nombre del contacto son obligatorios para este tipo de persona.');
        return;
      }
    } else if (!fullName.trim()) {
      setError('Por favor completa todos los campos.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    if (password.length < MIN_INVITE_PASSWORD_LENGTH) {
      setError(`La contraseña debe tener al menos ${MIN_INVITE_PASSWORD_LENGTH} caracteres.`);
      return;
    }

    setLoading(true);
    try {
      // La sesión más fresca (el cliente la renueva si venció) y, si el
      // navegador la perdió, la del enlace.
      const { data: { session } } = await createSupabaseBrowserClient().auth.getSession();
      const token = session?.access_token ?? tokenDelEnlace.current;
      if (!token) {
        throw new Error('Tu enlace ya no es válido. Pide que te reenvíen la invitación.');
      }

      const result = await acceptInvitation(
        token,
        esAdmin
          ? { fullName: fullName.trim(), phone: phone.trim(), password }
          : {
              fullName: requiresBusinessName ? undefined : fullName.trim(),
              phone: phone.trim(),
              password,
              person_type_id: personTypeId,
              identification_type_id: identificationTypeId,
              document_number: documentNumber.trim(),
              business_name: requiresBusinessName ? businessName.trim() : undefined,
              contact_name: requiresBusinessName ? contactName.trim() : undefined,
            }
      );

      setRedirectUrl(result.redirectUrl);
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'Error al completar el registro.');
    } finally {
      setLoading(false);
    }
  };

  if (invitacion) return <InvitationGate token={invitacion} />;

  if (checking) {
    return (
      <div className="min-h-screen bg-[#F7F5EE] flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 border-4 border-mm-gll border-t-mm-g rounded-full animate-spin mb-4" />
        <p className="text-sm font-semibold text-mm-txs">Verificando invitación...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F5EE] flex flex-col items-center justify-center p-4 py-12 relative overflow-hidden">
      {/* Background decorations */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-mm-gbg rounded-full blur-3xl opacity-60 pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-mm-gbg rounded-full blur-3xl opacity-60 pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md bg-white border border-mm-crd rounded-[32px] shadow-2xl p-8 relative z-10 flex flex-col items-center"
      >
        {/* System logo */}
        <BrandLogo className="text-3xl mb-8" />

        <AnimatePresence mode="wait">
          {!authenticated || !hasInvite ? (
            <motion.div
              key="invalid-invite"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="text-center w-full"
            >
              <div className="w-16 h-16 bg-red-50 border border-red-200 rounded-full flex items-center justify-center text-r mx-auto mb-4">
                <Mail className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-display text-mm-g mb-3">Enlace Inválido o Expirado</h2>
              <p className="text-sm text-mm-txw leading-relaxed mb-6">
                Este enlace de invitación no es válido, ya ha sido utilizado o ha expirado.
                Por favor, solicita al administrador de tu plaza que te envíe una nueva invitación.
              </p>
              <Button onClick={() => router.push('/')} className="w-full">
                Ir al Inicio
              </Button>
            </motion.div>
          ) : success ? (
            <motion.div
              key="success-invite"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center w-full"
            >
              <div className="w-16 h-16 bg-[#D8F3DC] border border-[#0E3B2F]/20 rounded-full flex items-center justify-center text-[#0E3B2F] mx-auto mb-4 animate-pop-in">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-display text-mm-g mb-3">¡Registro Completado! 🎉</h2>
              <p className="text-sm text-mm-txw leading-relaxed mb-6">
                {plaza ? (
                  <>
                    Tu cuenta quedó lista: ya eres parte del equipo de{' '}
                    <span className="font-bold text-mm-g">{plaza}</span>.
                  </>
                ) : esAdmin ? (
                  <>
                    Tu cuenta de administrador quedó lista. De ahora en adelante, al ingresar
                    te pediremos además un código de 6 dígitos que te llegará al correo.
                  </>
                ) : (
                  <>
                    Tu perfil de vendedor ha sido creado exitosamente y has sido asignado como miembro del comercio{' '}
                    <span className="font-bold text-mm-g">{storeName}</span>.
                  </>
                )}
              </p>
              <WhatsappVerificationCard phone={phone.trim()} className="mb-6" />
              <Button
                onClick={() => router.push(redirectUrl ?? (esAdmin ? '/admin' : '/seller/onboarding'))}
                size="lg"
                className="w-full"
              >
                Ir a mi panel →
              </Button>
            </motion.div>
          ) : (
            <motion.div
              key="form-invite"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="w-full"
            >
              <div className="text-center mb-6">
                <h2 className="text-2xl font-display text-mm-g mb-2">Completar Registro</h2>
                <p className="text-xs text-mm-txw">
                  {plaza ? (
                    <>
                      Te invitaron al equipo de <span className="font-bold text-mm-g">{plaza}</span>
                      {roleLabel && (
                        <> como <span className="font-bold text-mm-g">{roleLabel}</span></>
                      )}
                      .
                    </>
                  ) : esAdmin ? (
                    <>
                      Has sido invitado a administrar MercaMesa
                      {roleLabel && (
                        <> como <span className="font-bold text-mm-g">{roleLabel}</span></>
                      )}
                      .
                    </>
                  ) : (
                    <>
                      Has sido invitado a formar parte de{' '}
                      <span className="font-bold text-mm-g">{storeName}</span>.
                    </>
                  )}
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3.5 bg-red-50 border border-red-200 text-r rounded-xl text-xs font-semibold leading-relaxed">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Email Read Only */}
                <div className="flex flex-col gap-1.5 w-full">
                  <label className="text-xs font-semibold text-mm-txw ml-1">Correo Electrónico</label>
                  <div className="px-4 py-2.5 rounded-xl border border-mm-crd bg-mm-gbg text-mm-txw text-sm select-none flex items-center gap-2">
                    <Mail className="w-4 h-4 text-mm-txw" />
                    <span>{email}</span>
                  </div>
                </div>

                {(esAdmin || !requiresBusinessName) && (
                  <div className="relative">
                    <Input
                      label="Nombre Completo"
                      name="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ej: Carlos Alberto Gómez"
                      required
                    />
                  </div>
                )}

                <PhoneInput
                  label="Celular / Teléfono"
                  name="phone"
                  value={phone}
                  onChange={setPhone}
                  required
                />

                {/* Tipo de persona, identificación y documento son requisitos
                    de facturación de una tienda. Un administrador no factura,
                    así que no se le piden. */}
                {!esAdmin && (
                  <>
                <Select
                  label="Tipo de persona"
                  name="person_type_id"
                  value={personTypeId}
                  onChange={(e) => setPersonTypeId(e.target.value)}
                  disabled={loadingTypes}
                  required
                >
                  <option value="" disabled>
                    {loadingTypes ? 'Cargando...' : 'Selecciona...'}
                  </option>
                  {personTypes.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>

                <Select
                  label="Tipo de identificación"
                  name="identification_type_id"
                  value={identificationTypeId}
                  onChange={(e) => setIdentificationTypeId(e.target.value)}
                  disabled={!personTypeId}
                  required
                >
                  <option value="" disabled>
                    {personTypeId ? 'Selecciona...' : 'Elige primero el tipo de persona'}
                  </option>
                  {identificationOptions.map((type) => (
                    <option key={type.id} value={type.id}>{type.name}</option>
                  ))}
                </Select>

                <div className="relative">
                  <Input
                    label="Número de identificación"
                    name="document_number"
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    placeholder="Ej: 1234567890"
                    required
                  />
                </div>

                {requiresBusinessName && (
                  <>
                    <div className="relative">
                      <Input
                        label="Razón social"
                        name="business_name"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Ej: Frutas del Campo S.A.S."
                        required
                      />
                    </div>

                    <div className="relative">
                      <Input
                        label="Nombre del contacto principal"
                        name="contact_name"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Ej: Carlos Alberto Gómez"
                        required
                      />
                    </div>
                  </>
                )}
                  </>
                )}

                <div className="relative">
                  <Input
                    label="Contraseña"
                    type={showPass ? 'text' : 'password'}
                    name="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-4 top-[38px] text-mm-txw hover:text-mm-g transition-colors"
                  >
                    {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                <div className="relative">
                  <Input
                    label="Confirmar Contraseña"
                    type={showConfirmPass ? 'text' : 'password'}
                    name="confirmPassword"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite tu contraseña"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    className="absolute right-4 top-[38px] text-mm-txw hover:text-mm-g transition-colors"
                  >
                    {showConfirmPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                <div className="pt-4">
                  <Button type="submit" loading={loading} className="w-full">
                    {loading ? 'Creando perfil...' : 'Confirmar y Unirme'}
                  </Button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
