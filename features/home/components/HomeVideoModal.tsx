import { Modal } from '@/components/ui/modal/modal';
import { HOME_STORY_VIDEO, HOME_STORY_VIDEO_EMBED } from '../content';

/**
 * El video de MercaMesa (YouTube), en una ventana sobre la página. Al cerrarla el
 * reproductor se desmonta y el sonido se corta.
 */
export function HomeVideoModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={HOME_STORY_VIDEO.title} maxWidth="max-w-4xl">
      <div className="p-4 sm:p-6">
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-tinta">
          <iframe
            src={HOME_STORY_VIDEO_EMBED}
            title={HOME_STORY_VIDEO.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 h-full w-full border-0"
          />
        </div>
      </div>
    </Modal>
  );
}
