import { BentoGrid } from '@/components/eas/bento-grid';
import { useMarkInteractive } from '@/hooks/use-mark-interactive';

export default function EasIndex() {
  useMarkInteractive();
  return <BentoGrid />;
}
