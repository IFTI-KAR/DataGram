import {
  Activity,
  AudioLines,
  Bot,
  Code2,
  Cpu,
  Eye,
  Film,
  Globe,
  Landmark,
  Layers,
  MessageSquareText,
  Scale,
  Stethoscope,
  Table2,
  TrendingUp,
} from 'lucide-react';
import type { DomainSlug } from '../types/dataset';

interface DomainIconProps {
  slug: DomainSlug;
  className?: string;
}

export function DomainIcon({ slug, className = 'w-5 h-5' }: DomainIconProps) {
  switch (slug) {
    case 'llm-nlp':
      return <MessageSquareText className={className} strokeWidth={1.75} />;
    case 'computer-vision':
      return <Eye className={className} strokeWidth={1.75} />;
    case 'video-3d':
      return <Film className={className} strokeWidth={1.75} />;
    case 'audio-speech':
      return <AudioLines className={className} strokeWidth={1.75} />;
    case 'tabular-ml':
      return <Table2 className={className} strokeWidth={1.75} />;
    case 'medical-bio':
      return <Stethoscope className={className} strokeWidth={1.75} />;
    case 'multimodal':
      return <Layers className={className} strokeWidth={1.75} />;
    case 'code':
      return <Code2 className={className} strokeWidth={1.75} />;
    case 'robotics':
      return <Bot className={className} strokeWidth={1.75} />;
    case 'time-series':
      return <Activity className={className} strokeWidth={1.75} />;
    case 'finance':
      return <TrendingUp className={className} strokeWidth={1.75} />;
    case 'climate-geo':
      return <Globe className={className} strokeWidth={1.75} />;
    case 'rl':
      return <Cpu className={className} strokeWidth={1.75} />;
    case 'social-policy':
      return <Landmark className={className} strokeWidth={1.75} />;
    default:
      return <Scale className={className} strokeWidth={1.75} />;
  }
}
