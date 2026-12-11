'use client';

import { ExternalLink } from 'lucide-react';
import { useLegalLinks } from '@/features/auth/hooks/use-legal-links';
import { LEGAL_LABELS } from '@/lib/legal/current-documents';

/**
 * Los enlaces a los documentos legales vigentes, para consultarlos cuando se quiera
 * y no solo al aceptarlos en `LegalGate`. Si el administrador no ha publicado
 * ninguno, no se muestra nada.
 */
export function LegalLinks() {
  const { links } = useLegalLinks();

  if (links.length === 0) return null;

  return (
    <section aria-labelledby="documentos-legales" className="border-t border-mm-crd pt-6">
      <h3 id="documentos-legales" className="mb-3 text-sm font-bold text-mm-g">
        Documentos legales
      </h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {links.map((doc) => (
          <li key={doc.id}>
            <a
              href={doc.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-2xl border border-mm-crd bg-mm-gbg/30 px-4 py-3 transition-colors hover:bg-mm-gbg/60"
            >
              <span className="text-sm font-bold text-mm-g">
                {LEGAL_LABELS[doc.kind] ?? doc.kind}
                <span className="ml-2 font-normal text-mm-txw">Versión {doc.version}</span>
              </span>
              <ExternalLink className="h-4 w-4 shrink-0 text-mm-txw" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
