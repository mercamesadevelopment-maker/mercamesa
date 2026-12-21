import { MessageCircle, Sparkles } from 'lucide-react';
import { Stamp } from '@/components/ui/stamp';
import { cn } from '@/lib/utils/cn';

const TEXTOS = {
  comprador: {
    titulo: 'Pídele a Carolina tu mercado',
    texto: 'Pregúntale por productos, precios y tu pedido. Te responde al instante, aquí mismo.',
  },
  comercio: {
    titulo: 'Carolina te ayuda con tu comercio',
    texto: 'Precios, inventario y pedidos, escribiéndole. Te responde al instante, aquí mismo.',
  },
} as const;

interface CarolinaCardProps {
  variante: keyof typeof TEXTOS;
  onAbrir: () => void;
  className?: string;
}

/** La invitación a hablar con Carolina desde la web. Solo presenta: abrir el chat lo decide quien la usa. */
export function CarolinaCard({ variante, onAbrir, className }: CarolinaCardProps) {
  const { titulo, texto } = TEXTOS[variante];

  return (
    <section
      data-tour="carolina"
      aria-label="Chat con Carolina"
      className={cn(
        'mm-rise relative overflow-hidden rounded-[28px] bg-tinta text-white px-5 py-5 sm:px-8 sm:py-6',
        className,
      )}
    >
      <div
        aria-hidden
        className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-lima opacity-10 blur-3xl"
      />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div className="shrink-0 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-lima text-tinta">
            <MessageCircle className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h2 className="font-display text-lg sm:text-xl font-extrabold leading-tight">{titulo}</h2>
              <Stamp tono="ahorro" className="hidden sm:inline-flex">
                <Sparkles className="h-3 w-3" aria-hidden /> Nuevo en la web
              </Stamp>
            </div>
            <p className="text-sm text-white/80 leading-snug">{texto}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onAbrir}
          className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-lima px-6 py-3 text-sm font-extrabold text-tinta transition-transform hover:-translate-y-0.5 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lima"
        >
          Hablar con Carolina
        </button>
      </div>
    </section>
  );
}
