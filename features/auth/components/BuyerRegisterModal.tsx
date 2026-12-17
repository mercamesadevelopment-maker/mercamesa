'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { X, Eye, EyeOff, ArrowRight, CheckCircle2 } from 'lucide-react';

import { ROLE_ROUTES } from '@/lib/auth/roles';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/form-fields';
import { StepBar } from '@/components/ui/step-bar';
import { PhoneInput } from '@/components/ui/phone-input/PhoneInput';
import { useAuthHooks } from '../hooks/useAuth';
import { useIdentificationTypes } from '@/features/auth/hooks/use-identification-types';
import { useLegalLinks } from '@/features/auth/hooks/use-legal-links';
import { toE164 } from '@/lib/phone/phone';
import { validateDocumentNumber } from '@/lib/identification/validate-document';
import { WhatsappVerificationCard } from '@/features/phone-verification/components/WhatsappVerificationCard';

const TERMS_VERSION = '2026-07-24';

type BuyerType = 'retail' | 'wholesale';

export function BuyerRegisterModal({
  isOpen,
  onClose,
  onLoginClick,
  redirectTo,
  defaultEmail,
}: {
  isOpen: boolean;
  onClose: () => void;
  /**
   * Salida hacia el inicio de sesión cuando el correo ya tiene cuenta. Recibe el
   * correo escrito para no obligar a teclearlo otra vez. Sin este prop el aviso
   * se muestra igual, solo sin botón.
   */
  onLoginClick?: (email: string) => void;
  /**
   * A dónde ir tras crear la cuenta e iniciar sesión, en vez del panel del rol:
   * el producto o tienda que le compartieron a la persona antes de registrarse.
   */
  redirectTo?: string | null;
  /** Correo con el que llega la persona; p. ej. desde el ingreso, si su cuenta se cerró por inactividad. */
  defaultEmail?: string;
}) {
  const router = useRouter();
  const {
    registerBuyer,
    requestSignupCode,
    login,
    loading,
    error,
    errorCode,
    cooldownSeconds,
  } = useAuthHooks();

  const { personTypes, loading: loadingTypes } = useIdentificationTypes();
  // Los documentos legales vigentes, para poder enlazarlos en la casilla. Antes
  // decía «Acepto los términos y condiciones» sin que hubiera nada que leer.
  const { terms, privacy } = useLegalLinks();

  // 0 formulario · 1 código · 2 listo. El código va en medio porque la cuenta no
  // se crea hasta que el correo esté confirmado.
  const [paso, setPaso] = useState(0);
  // El formulario se lee con `FormData` al enviarlo, pero ahora hay un paso
  // después: si no se guardaran acá, los datos se perderían al pasar al código.
  const [datos, setDatos] = useState<Record<string, string>>(defaultEmail ? { email: defaultEmail } : {});
  const [codigo, setCodigo] = useState('');
  // Los errores del paso 0. Antes solo existía el de la contraseña; el resto
  // del formulario no se validaba hasta después de confirmar el correo.
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [personTypeId, setPersonTypeId] = useState('');
  const [identificationTypeId, setIdentificationTypeId] = useState('');
  const [buyerType, setBuyerType] = useState<BuyerType>('retail');
  // El resto del formulario se lee con `FormData`, pero el teléfono necesita
  // estado: el selector de país y el campo son un solo valor en E.164.
  const [phone, setPhone] = useState('');
  // Se guarda al enviar para poder pasarlo al inicio de sesión si resulta que
  // ese correo ya tiene cuenta; el campo se lee con `FormData` y para entonces
  // ya no está a mano.
  const [submittedEmail, setSubmittedEmail] = useState('');

  // El primero de la lista queda preseleccionado, como antes lo estaba "Natural".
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

  /**
   * Hay un envío en curso.
   *
   * `loading` no alcanza: es estado de React y se actualiza de forma asíncrona,
   * así que entre el primer clic y el re-render queda una rendija por la que
   * entra el segundo. Un ref cambia en el mismo instante. El botón ya no se deja
   * clicar (`Button` respeta `loading` desde que se corrigió el orden de
   * `disabled` frente al spread), pero el `Enter` sostenido sobre el formulario
   * y los reintentos del navegador no pasan por el botón.
   */
  const enviando = useRef(false);

  /** Paso 0: se valida el formulario y se pide el código al correo escrito. */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Cada envío de más manda un correo de verdad.
    if (enviando.current) return;
    setFormError(null);

    const formData = new FormData(e.currentTarget as HTMLFormElement);
    const password = formData.get('password') as string;
    const confirmPassword = formData.get('confirm_password') as string;
    const email = formData.get('email') as string;
    const documentNumber = (formData.get('document_number') as string) || '';

    if (password !== confirmPassword) {
      // Antes salía sin decir nada y el botón simplemente no hacía efecto.
      setFormError('Las contraseñas no coinciden.');
      return;
    }

    /**
     * Todo lo que se pueda comprobar sin servidor, ANTES de pedir el código.
     *
     * El teléfono y el documento se validaban solo al crear la cuenta, o sea
     * después de confirmar el correo: un número mal escrito se descubría al
     * final, con todo el formulario ya lleno y un código gastado.
     */
    const slug = identificationOptions.find((t) => t.id === identificationTypeId)?.slug;
    const documentoError = validateDocumentNumber(documentNumber, slug);
    if (documentoError) {
      setFormError(documentoError);
      return;
    }

    // El mismo `toE164` que usa el servidor, para que no puedan discrepar.
    if (!toE164(phone)) {
      setFormError('El teléfono no es un número válido. Revisa el indicativo y el número.');
      return;
    }

    setSubmittedEmail(email);
    setDatos({
      email,
      password,
      document_number: formData.get('document_number') as string,
      full_name: (formData.get('full_name') as string) || '',
      business_name: (formData.get('business_name') as string) || '',
      contact_name: (formData.get('contact_name') as string) || '',
      phone: formData.get('phone') as string,
    });

    enviando.current = true;
    try {
      // El documento y el celular viajan para que el servidor diga, ANTES del
      // código, si ya son de otra cuenta. Antes solo se miraba el correo, y al
      // corregirlos en el formulario se seguía sin revisar nada.
      await requestSignupCode(email, { document_number: documentNumber, phone });
      setCodigo('');
      setPaso(1);
    } catch (err) {
      console.error(err);
    } finally {
      enviando.current = false;
    }
  };

  /** Paso 1: con el código confirmado, recién ahora se crea la cuenta. */
  const handleVerificar = async (e: React.FormEvent) => {
    e.preventDefault();
    // Dos envíos crean dos registros. El servidor ahora responde lo mismo a los
    // dos, pero no hay razón para mandar el segundo.
    if (enviando.current) return;

    enviando.current = true;
    try {
      await registerBuyer({
        email: datos.email,
        password: datos.password,
        person_type_id: personTypeId,
        identification_type_id: identificationTypeId,
        document_number: datos.document_number,
        full_name: !requiresBusinessName ? datos.full_name : undefined,
        business_name: requiresBusinessName ? datos.business_name : undefined,
        contact_name: requiresBusinessName ? datos.contact_name : undefined,
        phone: datos.phone,
        buyer_type: buyerType,
        terms_version: TERMS_VERSION,
        code: codigo,
      });

      setSuccess(true);
    } catch (err) {
      console.error(err);
    } finally {
      enviando.current = false;
    }
  };

  const handleReenviar = async () => {
    if (cooldownSeconds > 0 || loading) return;
    try {
      await requestSignupCode(datos.email, { document_number: datos.document_number, phone: datos.phone });
    } catch (err) {
      console.error(err);
    }
  };

  /**
   * Entrar tras registrarse.
   *
   * Antes esto hacía `dispatch({ type: 'LOGIN', role: buyerType })`: sin perfil
   * y con el tipo de comprador crudo en lugar del rol. Por eso al entrar se
   * veían los datos por defecto y ningún módulo. Ahora se inicia sesión de
   * verdad, que además deja la sesión de Supabase coherente con el estado.
   */
  /**
   * La sesión de la cuenta recién creada, una sola vez: la pide verificar el
   * WhatsApp (el código sale del perfil con sesión) y la reutiliza «Entrar».
   */
  const sesion = useRef<ReturnType<typeof login> | null>(null);
  const iniciarSesion = () => {
    sesion.current ??= login(datos.email, datos.password).catch((err) => {
      sesion.current = null;
      throw err;
    });
    return sesion.current;
  };

  const handleEntrar = async () => {
    try {
      const result = await iniciarSesion();
      onClose();
      if ('roleKey' in result) {
        router.push(redirectTo || ROLE_ROUTES[result.roleKey as keyof typeof ROLE_ROUTES] || '/marketplaces');
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-mm-g/40 backdrop-blur-sm"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[32px] bg-white shadow-2xl"
      >
        <button
          onClick={onClose}
          className="absolute right-6 top-6 z-10 rounded-full p-2 transition-colors hover:bg-mm-gbg"
        >
          <X className="h-6 w-6 text-mm-txs" />
        </button>

        <div className="overflow-y-auto p-8 md:p-10">
          {success ? (
            <div className="py-8 text-center">
              <div className="mb-6 inline-block animate-pop-in text-8xl">🛒</div>

              <h2 className="mb-4 font-display text-4xl text-mm-g">¡Listo, bienvenido! 🎉</h2>

              <p className="mx-auto mb-8 max-w-md text-mm-txs">
                Tu cuenta de comprador ha sido creada con éxito. Ya puedes empezar a comprar en MercaMesa.
              </p>

              <WhatsappVerificationCard
                phone={phone}
                prepare={async () => {
                  await iniciarSesion();
                }}
                className="mx-auto mb-8 max-w-md"
              />

              <Button
                size="lg"
                className="mx-auto w-full max-w-xs"
                loading={loading}
                onClick={handleEntrar}
              >
                Entrar a mi cuenta
                <ArrowRight className="h-5 w-5" />
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-8 text-center">
                <h2 className="mb-2 font-display text-3xl text-mm-g">
                  {paso === 1 ? 'Confirma tu correo' : 'Crea tu cuenta de comprador'}
                </h2>
                <p className="text-mm-txs">
                  {paso === 1 ? (
                    <>
                      Enviamos un código de 6 dígitos a{' '}
                      <span className="font-medium text-mm-g">{datos.email}</span>.
                    </>
                  ) : (
                    'Regístrate para comprar en MercaMesa.'
                  )}
                </p>
              </div>

              <StepBar step={paso} total={2} />

              {formError && (
                <div className="mb-5 rounded-2xl bg-red-100 p-4 text-sm text-red-600">
                  {formError}
                </div>
              )}

              {error && (
                <div className="mb-5 rounded-2xl bg-red-100 p-4 text-sm text-red-600">
                  <p>{error}</p>

                  {/* Si el correo ya tiene cuenta, el aviso no basta: hay que
                      poder entrar desde aquí. El camino inverso (login →
                      registro) ya existía. */}
                  {errorCode === 'email_exists' && onLoginClick && (
                    <button
                      type="button"
                      onClick={() => onLoginClick(submittedEmail)}
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-red-700 underline underline-offset-2 transition-colors hover:text-red-900"
                    >
                      Iniciar sesión
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}

              {paso === 1 ? (
                <form onSubmit={handleVerificar} className="mx-auto max-w-sm space-y-5">
                  <Input
                    label="Código de 6 dígitos"
                    name="code"
                    inputMode="numeric"
                    maxLength={6}
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="text-center text-2xl tracking-[0.5em]"
                    autoFocus
                    required
                  />

                  <Button
                    type="submit"
                    className="w-full"
                    loading={loading}
                    disabled={codigo.length !== 6}
                  >
                    Crear cuenta
                    <ArrowRight className="h-5 w-5" />
                  </Button>

                  {/* La salida del callejón sin salida.
                      Si ese correo ya tiene cuenta, la pantalla no puede decirlo
                      —sería una forma de averiguar quién está registrado— y el
                      código nunca va a llegar. Al dueño del correo le avisamos por
                      correo; acá queda el camino para quien lo sospeche. */}
                  <p className="rounded-2xl bg-mm-gbg/40 p-4 text-center text-xs text-mm-txs">
                    ¿No te llega? Revisa el correo no deseado. Si ya tenías cuenta con
                    ese correo, no te enviamos ningún código:{' '}
                    {onLoginClick ? (
                      <button
                        type="button"
                        onClick={() => onLoginClick(submittedEmail)}
                        className="font-semibold text-mm-g underline underline-offset-2"
                      >
                        inicia sesión
                      </button>
                    ) : (
                      'inicia sesión'
                    )}
                    .
                  </p>

                  <div className="flex items-center justify-between text-sm">
                    <button
                      type="button"
                      onClick={() => setPaso(0)}
                      className="font-medium text-mm-txs hover:underline"
                    >
                      Corregir mis datos
                    </button>

                    <button
                      type="button"
                      onClick={handleReenviar}
                      disabled={cooldownSeconds > 0 || loading}
                      className="font-medium text-mm-g hover:underline disabled:cursor-not-allowed disabled:text-mm-txw disabled:no-underline"
                    >
                      {cooldownSeconds > 0 ? `Reenviar en ${cooldownSeconds}s` : 'Reenviar código'}
                    </button>
                  </div>
                </form>
              ) : (

              <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Tipo de persona"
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

                <Select label="¿Compras al detal o al por mayor?" value={buyerType} onChange={(e) => setBuyerType(e.target.value as BuyerType)}>
                  <option value="retail">Al detal (minorista)</option>
                  <option value="wholesale">Al por mayor (mayorista)</option>
                </Select>

                <Select
                  label="Tipo de identificación"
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

                <Input label="Número de identificación" name="document_number" defaultValue={datos.document_number} placeholder="1234567890" required />

                {!requiresBusinessName && (
                  <Input label="Nombre completo" name="full_name" defaultValue={datos.full_name} placeholder="Juan Pérez" required className="sm:col-span-2" />
                )}

                {requiresBusinessName && (
                  <>
                    <Input label="Razón social" name="business_name" defaultValue={datos.business_name} placeholder="Restaurante El Sabor S.A.S." required />
                    <Input label="Nombre del contacto principal" name="contact_name" defaultValue={datos.contact_name} placeholder="Juan Pérez" required />
                  </>
                )}

                <Input label="Correo electrónico" name="email" type="email" defaultValue={datos.email} placeholder="juan@correo.com" required className="sm:col-span-2" />

                <PhoneInput
                  label="Teléfono celular"
                  name="phone"
                  value={phone}
                  onChange={setPhone}
                  required
                />

                <div className="relative">
                  <Input
                    label="Contraseña"
                    name="password"
                    type={showPass ? 'text' : 'password'}
                    placeholder="••••••••"
                    required
                  />

                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-4 top-10 text-mm-txw transition-colors hover:text-mm-g"
                  >
                    {showPass ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>

                <Input label="Confirmar contraseña" name="confirm_password" type={showPass ? 'text' : 'password'} placeholder="••••••••" required />

                <div className="mt-2 flex items-start gap-2 text-xs text-mm-txs sm:col-span-2">
                  <input type="checkbox" required className="mt-0.5 rounded border-mm-crd text-mm-g focus:ring-mm-g" />
                  <span>
                    Acepto{' '}
                    {terms ? (
                      <a
                        href={terms.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-mm-g underline underline-offset-2"
                      >
                        los términos y condiciones
                      </a>
                    ) : (
                      'los términos y condiciones'
                    )}{' '}
                    y{' '}
                    {privacy ? (
                      <a
                        href={privacy.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-mm-g underline underline-offset-2"
                      >
                        la política de tratamiento de datos
                      </a>
                    ) : (
                      'la política de tratamiento de datos'
                    )}
                    .
                  </span>
                </div>

                <Button type="submit" className="mt-4 w-full sm:col-span-2" loading={loading}>
                  Continuar
                  <ArrowRight className="h-5 w-5" />
                </Button>
              </form>
              )}
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
