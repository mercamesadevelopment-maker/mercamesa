'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FileText, Eye, Upload, AlertCircle, Loader, History, ChevronDown, ChevronUp } from 'lucide-react';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * La documentación de una tienda: subirla, consultarla y ver su histórico.
 *
 * Vive acá y no dentro del modal del admin porque lo usan tres pantallas: el
 * modal de /admin/stores, el de /seller/onboarding y la pestaña «Documentos» de
 * /seller/settings. Antes era el cuerpo de `StoreDocumentsModal`, que ahora es
 * solo la cáscara.
 *
 * La diferencia entre un uso y otro es mínima y va por props: quién puede
 * decidir el estado (`canReview`) y si hay algo que cerrar (`onCancel`).
 */

interface StoreDocumentsPanelProps {
  storeId: string;
  /**
   * Habilita decidir el estado (Pendiente/Aprobado/Rechazado).
   *
   * Por defecto `false`: la tienda sube y consulta, pero aprobar su propia
   * documentación es justamente lo que no puede hacer. Es comodidad de
   * interfaz, no la protección: quien manda es el servidor, que ignora el
   * estado que venga de quien no tenga permiso de administración.
   */
  canReview?: boolean;
  /** Se guardó algo. El modal lo usa para refrescar la lista de atrás. */
  onSaved?: () => void;
  /** Si viene, se dibuja el botón «Cancelar». En una pestaña no hay qué cerrar. */
  onCancel?: () => void;
  /**
   * Los documentos recién leídos, cada vez que el panel los consulta.
   *
   * Existe para que quien lo envuelve pueda mostrar algo derivado —el estado de
   * verificación de la tienda, por ejemplo— sin repetir la petición y sin
   * arriesgarse a que las dos respuestas se contradigan.
   */
  onDocumentsLoaded?: (documents: DocumentItem[]) => void;
}

interface DocumentItem {
  id: string; // document_type_id
  name: string;
  slug: string;
  is_required: boolean;
  document_id: string | null;
  file_url: string | null;
  signedUrl: string | null;
  status: 'pending' | 'approved' | 'rejected';
  uploaded_at: string | null;
}

/** Una entrada del histórico: una versión subida o una decisión. */
interface DocumentEvent {
  id: string;
  eventType: 'upload' | 'status_change';
  status: 'pending' | 'approved' | 'rejected';
  previousStatus: 'pending' | 'approved' | 'rejected' | null;
  createdAt: string;
  actorName: string | null;
  signedUrl: string | null;
}

const ESTADO_LABEL: Record<string, string> = {
  pending: 'Pendiente',
  approved: 'Aprobado',
  rejected: 'Rechazado',
};

/** Qué pasó, en una frase. */
function describirEvento(e: DocumentEvent): string {
  if (e.eventType === 'upload') {
    return e.previousStatus
      ? `Reemplazó el archivo (antes: ${ESTADO_LABEL[e.previousStatus]})`
      : 'Subió el archivo';
  }
  return `Marcó como ${ESTADO_LABEL[e.status]?.toLowerCase() ?? e.status}`;
}

export function StoreDocumentsPanel({
  storeId,
  canReview = false,
  onSaved,
  onCancel,
  onDocumentsLoaded,
}: StoreDocumentsPanelProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [fileEdits, setFileEdits] = useState<Record<string, File>>({});
  const [statusEdits, setStatusEdits] = useState<Record<string, 'pending' | 'approved' | 'rejected'>>({});
  // El repo no tiene librería de toasts: los errores posteriores a una acción se
  // muestran con ConfirmModal, igual que en la pestaña de parametrización.
  const [saveError, setSaveError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  /** El reemplazo de un documento ya aprobado, esperando confirmación. */
  const [reemplazo, setReemplazo] = useState<{ doc: DocumentItem; file: File } | null>(null);
  // El histórico se pide al desplegarlo, no al cargar el panel: cada evento
  // necesita una URL firmada, y firmarlas todas de entrada sería caro y casi
  // siempre inútil.
  const [expandido, setExpandido] = useState<string | null>(null);
  const [historial, setHistorial] = useState<Record<string, DocumentEvent[]>>({});
  const [cargandoHistorial, setCargandoHistorial] = useState(false);

  const toggleHistorial = async (documentTypeId: string) => {
    if (expandido === documentTypeId) {
      setExpandido(null);
      return;
    }

    setExpandido(documentTypeId);

    if (historial[documentTypeId]) return;

    try {
      setCargandoHistorial(true);
      const res = await fetch(
        `/api/stores/${storeId}/documents/history?document_type_id=${documentTypeId}`
      );
      const json = await res.json();
      if (json.data) {
        setHistorial((prev) => ({ ...prev, [documentTypeId]: json.data }));
      }
    } catch (err) {
      console.error('No se pudo cargar el historial del documento', err);
    } finally {
      setCargandoHistorial(false);
    }
  };

  /** Si el panel sigue en pantalla. Ver `handleSave`. */
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  /**
   * El callback, en un ref.
   *
   * Metido en las dependencias de `fetchDocs`, un padre que lo redefina en cada
   * render volvería a disparar la carga sin parar.
   */
  const onDocumentsLoadedRef = useRef(onDocumentsLoaded);
  useEffect(() => {
    onDocumentsLoadedRef.current = onDocumentsLoaded;
  });

  const fetchDocs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/stores/${storeId}/documents`);
      const json = await res.json();
      if (json.data) {
        setDocuments(json.data);
        onDocumentsLoadedRef.current?.(json.data);
      }
    } catch (err) {
      console.error('Error fetching store documents:', err);
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  /**
   * Se parte de cero al cambiar de tienda.
   *
   * En el modal esto colgaba de `isOpen`, porque entre una apertura y otra
   * pudieron guardarse cambios y mostrar el historial de antes sería mentir
   * sobre el estado. En la pestaña no hay apertura: el selector de tienda de
   * /seller/settings cambia `storeId` sin desmontar nada, así que la limpieza
   * cuelga de ahí.
   */
  useEffect(() => {
    fetchDocs();
    setFileEdits({});
    setStatusEdits({});
    setHistorial({});
    setExpandido(null);
    setGuardado(false);
  }, [storeId, fetchDocs]);

  const registrarArchivo = (docTypeId: string, file: File) => {
    setFileEdits((prev) => ({ ...prev, [docTypeId]: file }));
    setGuardado(false);
  };

  const handleFileChange = (doc: DocumentItem, file: File | undefined, input: HTMLInputElement) => {
    // Se suelta el input en cuanto se lee el archivo: lo que vale es el `File`
    // que queda en estado, y así volver a elegir el mismo archivo sigue
    // disparando el evento (si no, el navegador lo considera "sin cambios").
    input.value = '';
    if (!file) return;

    /**
     * Reemplazar un aprobado devuelve el documento a revisión y deja a la tienda
     * sin poder operar hasta que un administrador lo apruebe de nuevo. Se pide
     * confirmación antes de que eso pase sin querer.
     *
     * Solo cuando `!canReview`: para quien revisa, el estado final es el que él
     * elija en el selector, así que el archivo nuevo no lo manda a ninguna cola
     * y advertírselo sería falso.
     */
    if (!canReview && doc.status === 'approved') {
      setReemplazo({ doc, file });
      return;
    }

    registrarArchivo(doc.id, file);
  };

  const handleStatusChange = (docTypeId: string, status: 'pending' | 'approved' | 'rejected') => {
    setStatusEdits((prev) => ({ ...prev, [docTypeId]: status }));
    setGuardado(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      // Se corta antes de mandar nada: sin archivo, el documento no puede
      // existir, y el servidor respondería con un error por cada uno.
      if (canReview) {
        const sinArchivo = documents.filter(
          (d) => !d.file_url && !fileEdits[d.id] && (statusEdits[d.id] || d.status) !== d.status
        );
        if (sinArchivo.length > 0) {
          const nombres = sinArchivo.map((d) => `«${d.name}»`).join(', ');
          throw new Error(
            `Primero debes subir el archivo de ${nombres} para poder cambiar su estado.`
          );
        }
      }

      for (const doc of documents) {
        const file = fileEdits[doc.id];
        const status = statusEdits[doc.id] || doc.status;

        // Sin permiso de revisión lo único que se envía son archivos nuevos.
        const hayCambio = canReview ? file || status !== doc.status : !!file;
        if (!hayCambio) continue;

        const formData = new FormData();
        formData.append('document_type_id', doc.id);

        // El estado solo viaja cuando quien guarda puede decidirlo. Si no, el
        // servidor lo resuelve: un archivo nuevo vuelve a quedar en revisión.
        // Mandarlo igual era lo que rompía el reemplazo de un documento ya
        // aprobado — el servidor veía «approved» y respondía 403.
        if (canReview) {
          formData.append('status', status);
        }

        if (file) {
          formData.append('file', file);
        }
        if (doc.file_url && !file) {
          // If there's an existing file and we just change status, send the existing file_url
          formData.append('file_url', doc.file_url);
        }

        const res = await fetch(`/api/stores/${storeId}/documents`, {
          method: 'POST',
          body: formData,
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Error al guardar el documento');
        }
      }

      onSaved?.();

      // `onSaved` puede cerrar el modal, y entonces el panel ya no existe:
      // recargar sería un viaje al servidor para nadie.
      if (!montado.current) return;

      // En el modal esto no alcanza a verse. En la pestaña, que se queda
      // abierta, es la única señal de que se guardó.
      setFileEdits({});
      setStatusEdits({});
      setHistorial({});
      setGuardado(true);
      await fetchDocs();
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error ? err.message : 'Ocurrió un error al guardar los documentos.'
      );
    } finally {
      if (montado.current) setSaving(false);
    }
  };

  const getStatusBadge = (status: 'pending' | 'approved' | 'rejected', isEdited: boolean) => {
    const label = status === 'approved' ? 'Aprobado' : status === 'rejected' ? 'Rechazado' : 'Pendiente';
    const variant = status === 'approved' ? 'success' : status === 'rejected' ? 'error' : 'warning';
    return (
      <div className="flex items-center gap-2">
        <Badge variant={variant as any}>{label}</Badge>
        {isEdited && <span className="text-[10px] font-bold text-mm-oro uppercase">Editado</span>}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {loading ? (
        <div className="py-20 text-center text-mm-txw">
          <Loader className="w-8 h-8 animate-spin mx-auto mb-2 text-mm-g" />
          <p className="text-sm font-medium">Cargando documentación...</p>
        </div>
      ) : (
        <>
          <div className="bg-mm-gbg/20 p-4 rounded-2xl border border-mm-crd/50 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-mm-g shrink-0 mt-0.5" />
            <div className="text-xs text-mm-g font-medium leading-relaxed">
              {canReview ? (
                <>
                  Para que el comercio pueda invitar a nuevos miembros y operar en la plataforma,
                  debes subir y marcar como <strong>Aprobado</strong> cada uno de los documentos requeridos.
                </>
              ) : (
                <>
                  Sube cada uno de los documentos requeridos. Un administrador los revisará y
                  los marcará como <strong>Aprobado</strong>; hasta entonces el comercio no puede
                  invitar nuevos miembros ni operar en la plataforma. Si reemplazas un archivo
                  ya aprobado, vuelve a quedar en revisión.
                </>
              )}
            </div>
          </div>

          {guardado && (
            <div className="bg-mm-gbg/40 border border-mm-g/30 rounded-2xl p-4 text-xs font-medium text-mm-g">
              Se guardaron los cambios.
              {!canReview && ' Un administrador revisará los documentos que subiste.'}
            </div>
          )}

          <div className="divide-y divide-mm-crd/40 border-t border-b border-mm-crd/40">
            {documents.map((doc) => {
              const isFileEdited = !!fileEdits[doc.id];
              const currentStatus = statusEdits[doc.id] || doc.status;
              const isStatusEdited = currentStatus !== doc.status;
              // Ya subido antes, o seleccionado ahora y pendiente de guardar.
              const hasFile = !!doc.file_url || isFileEdited;

              const eventos = historial[doc.id];

              return (
                <div key={doc.id} className="py-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1 md:max-w-xs">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-mm-txw shrink-0" />
                      <h4 className="font-bold text-mm-g text-sm">{doc.name}</h4>
                    </div>
                    <p className="text-[10px] text-mm-txw font-bold uppercase tracking-wide">
                      {doc.is_required ? 'Obligatorio' : 'Opcional'}
                    </p>

                    {/* Antes no había forma de saber qué archivo se eligió
                        hasta después de guardar. */}
                    {isFileEdited && (
                      <p className="text-xs text-mm-g">
                        Nuevo: <span className="font-semibold">{fileEdits[doc.id].name}</span>
                        <br />
                        <span className="text-mm-txw">
                          La versión anterior se conserva en el historial.
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    {/* Document Status */}
                    {getStatusBadge(currentStatus, isStatusEdited || isFileEdited)}

                    {/* Download Link */}
                    {doc.signedUrl ? (
                      <a
                        href={doc.signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-mm-gbg hover:bg-mm-crd text-xs text-mm-g font-bold border border-mm-crd/40 transition-colors"
                        title="Ver Documento"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver</span>
                      </a>
                    ) : (
                      <span className="text-xs text-mm-txw italic">Sin archivo</span>
                    )}

                    {/* File Upload Trigger */}
                    <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-mm-gbg border border-mm-crd text-xs text-mm-g font-bold cursor-pointer transition-all shadow-sm">
                      <Upload className="w-3.5 h-3.5 text-mm-txw" />
                      <span>{doc.file_url ? 'Reemplazar' : 'Subir'}</span>
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={(e) => handleFileChange(doc, e.target.files?.[0], e.target)}
                        className="hidden"
                      />
                    </label>

                    {/* Status Selector. Solo para quien revisa; sin archivo no
                        hay estado que cambiar: el documento aún no existe. */}
                    {canReview && (
                      <select
                        value={currentStatus}
                        disabled={!hasFile}
                        title={!hasFile ? 'Sube primero el archivo para poder cambiar su estado' : undefined}
                        onChange={(e) => handleStatusChange(doc.id, e.target.value as any)}
                        className="px-3 py-1.5 rounded-lg border border-mm-crd bg-white text-xs text-mm-g font-semibold focus:border-mm-g outline-none transition-all cursor-pointer shadow-sm min-h-[34px] disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-mm-gbg"
                      >
                        <option value="pending">Pendiente</option>
                        <option value="approved">Aprobado</option>
                        <option value="rejected">Rechazado</option>
                      </select>
                    )}
                  </div>
                </div>

                {/* Historial: quién subió qué versión y quién decidió sobre
                    ella. Lo ven la tienda, el admin y el superadmin. */}
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => toggleHistorial(doc.id)}
                    className="flex items-center gap-1.5 text-xs font-bold text-mm-txw transition-colors hover:text-mm-g"
                  >
                    <History className="w-3.5 h-3.5" />
                    Ver historial
                    {expandido === doc.id
                      ? <ChevronUp className="w-3.5 h-3.5" />
                      : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  {expandido === doc.id && (
                    <div className="mt-3 rounded-xl border border-mm-crd/40 bg-mm-gbg/30 p-3">
                      {cargandoHistorial && !eventos ? (
                        <div className="flex items-center gap-2 text-xs text-mm-txw">
                          <Loader className="w-3.5 h-3.5 animate-spin" />
                          Cargando historial...
                        </div>
                      ) : !eventos || eventos.length === 0 ? (
                        <p className="text-xs text-mm-txw italic">
                          Este documento todavía no tiene historial.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {eventos.map((e) => (
                            <li
                              key={e.id}
                              className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mm-txs"
                            >
                              <span className="font-semibold text-mm-g">{describirEvento(e)}</span>
                              <span className="text-mm-txw">·</span>
                              {/* Los documentos anteriores al histórico no
                                  tienen autor: no hay de dónde sacarlo. */}
                              <span>{e.actorName ?? 'Autor no registrado'}</span>
                              <span className="text-mm-txw">·</span>
                              <span className="text-mm-txw">
                                {new Date(e.createdAt).toLocaleString('es-CO', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}
                              </span>
                              {e.signedUrl && (
                                <a
                                  href={e.signedUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-bold text-mm-g hover:underline"
                                >
                                  Ver archivo
                                </a>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row gap-3">
            {onCancel && (
              <Button
                type="button"
                variant="outline"
                className="w-full sm:flex-1"
                onClick={onCancel}
                disabled={saving}
              >
                Cancelar
              </Button>
            )}
            <Button
              type="button"
              className="w-full sm:flex-1"
              onClick={handleSave}
              loading={saving}
            >
              Guardar Cambios
            </Button>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={!!reemplazo}
        onClose={() => setReemplazo(null)}
        onConfirm={() => {
          if (reemplazo) registrarArchivo(reemplazo.doc.id, reemplazo.file);
          setReemplazo(null);
        }}
        title={`¿Reemplazar «${reemplazo?.doc.name ?? ''}»?`}
        message="Este documento ya está aprobado. Si lo reemplazas, vuelve a quedar en revisión y el comercio no podrá operar hasta que un administrador lo apruebe de nuevo."
        variant="warning"
        confirmText="Sí, reemplazar"
        cancelText="Cancelar"
      />

      <ConfirmModal
        isOpen={!!saveError}
        onClose={() => setSaveError(null)}
        onConfirm={() => setSaveError(null)}
        title="No se pudieron guardar los documentos"
        message={saveError ?? ''}
        variant="warning"
        confirmText="Entendido"
        hideCancel
      />
    </div>
  );
}
