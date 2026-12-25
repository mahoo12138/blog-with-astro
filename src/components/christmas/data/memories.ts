import { TREE_CONFIG } from '../app/config';
import {
  evaluateBranchDroop,
  evaluatePineRadius,
} from '../scene/tree/treeDistribution';

export type OrnamentStyle = 'star' | 'orb' | 'polaroid';
export type MemoryAspect = 'portrait' | 'landscape';

export interface Memory {
  id: string;
  image: string;
  title: string;
  date: string;
  caption: string;
  ornamentStyle: OrnamentStyle;
  aspect: MemoryAspect;
  objectPosition?: string;
  /** Curated fallback twilight palette when offline or awaiting photo upload */
  fallbackPalette: {
    skyTop: string;
    skyBottom: string;
    accent: string;
  };
  position: {
    x: number;
    y: number;
    z: number;
  };
  imageSource: 'remote' | 'local' | 'placeholder';
}

interface MemoryTemplate {
  id: string;
  slug: string;
  title: string;
  date: string;
  caption: string;
  ornamentStyle: OrnamentStyle;
  aspect: MemoryAspect;
  objectPosition?: string;
  /** Normalized tree height (0.14..0.84) */
  heightFraction: number;
  /** Azimuth around tree in radians */
  angleRad: number;
  fallbackPalette: {
    skyTop: string;
    skyBottom: string;
    accent: string;
  };
  /**
   * Local photo path under `/public/photos/` (e.g. `/photos/memory-01.jpg`).
   * Leave empty string `''` to render a curated starry keepsake card while awaiting a photo.
   */
  localImage?: string;
}

const MEMORY_TEMPLATES: MemoryTemplate[] = [
  {
    id: 'memory-01',
    slug: 'first-visit-apartment',
    title: '第一次来我的出租屋',
    date: 'Memory 01',
    caption: '我宝宝第一次来我的出租屋',
    ornamentStyle: 'polaroid',
    aspect: 'portrait',
    objectPosition: '50% 60%',
    heightFraction: 0.78,
    angleRad: 0.28,
    localImage: '/photos/memory-01.jpg',
    fallbackPalette: {
      skyTop: '#0b1830',
      skyBottom: '#233b5e',
      accent: '#f2d08b',
    },
  },
  {
    id: 'memory-02',
    slug: 'bbq-date',
    title: '一起去吃烤肉',
    date: 'Memory 02',
    caption: '不知道第几次去吃烤肉了',
    ornamentStyle: 'star',
    aspect: 'landscape',
    objectPosition: '50% 42%',
    heightFraction: 0.64,
    angleRad: 1.52,
    localImage: '/photos/memory-02.jpg',
    fallbackPalette: {
      skyTop: '#241118',
      skyBottom: '#572230',
      accent: '#f4b6c8',
    },
  },
  {
    id: 'memory-03',
    slug: 'screen-protector',
    title: '认真地贴手机膜',
    date: 'Memory 03',
    caption: '我宝宝帮我认真地贴手机膜',
    ornamentStyle: 'orb',
    aspect: 'portrait',
    objectPosition: '50% 42%',
    heightFraction: 0.5,
    angleRad: -0.58,
    localImage: '/photos/memory-03.jpg',
    fallbackPalette: {
      skyTop: '#161526',
      skyBottom: '#43384a',
      accent: '#f5cfa0',
    },
  },
  {
    id: 'memory-04',
    slug: 'home-cocktails',
    title: '一起学着调酒',
    date: 'Memory 04',
    caption: '学着网上调一个酒喝喝',
    ornamentStyle: 'star',
    aspect: 'portrait',
    objectPosition: '50% 56%',
    heightFraction: 0.36,
    angleRad: 0.86,
    localImage: '/photos/memory-04.jpg',
    fallbackPalette: {
      skyTop: '#12152a',
      skyBottom: '#312b4d',
      accent: '#a9d8f7',
    },
  },
  {
    id: 'memory-05',
    slug: 'fries-trio',
    title: '麦当劳薯条三重奏',
    date: 'Memory 05',
    caption: '麦当劳薯条三重奏',
    ornamentStyle: 'polaroid',
    aspect: 'landscape',
    objectPosition: '50% 50%',
    heightFraction: 0.22,
    angleRad: -0.18,
    localImage: '/photos/memory-05.jpg',
    fallbackPalette: {
      skyTop: '#1f1610',
      skyBottom: '#52341b',
      accent: '#ebd096',
    },
  },
  {
    id: 'memory-06',
    slug: 'air-fryer-bbq',
    title: '空气炸锅烤肉',
    date: 'Memory 06',
    caption: '一起用空气炸锅烤个肉吃',
    ornamentStyle: 'orb',
    aspect: 'portrait',
    objectPosition: '50% 48%',
    heightFraction: 0.71,
    angleRad: 2.75,
    localImage: '/photos/memory-06.jpg',
    fallbackPalette: {
      skyTop: '#0e1b24',
      skyBottom: '#26444b',
      accent: '#8de4cf',
    },
  },
  {
    id: 'memory-07',
    slug: 'first-anniversary-gift',
    title: '一周年纪念礼物',
    date: 'Memory 07',
    caption: '一周年纪念礼物',
    ornamentStyle: 'star',
    aspect: 'portrait',
    objectPosition: '50% 50%',
    localImage: '/photos/memory-07.jpg',
    heightFraction: 0.56,
    angleRad: -2.02,
    fallbackPalette: {
      skyTop: '#1a1426',
      skyBottom: '#422c3e',
      accent: '#f6d497',
    },
  },
  {
    id: 'memory-08',
    slug: 'anniversary-room-decor',
    title: '一周年房间布置',
    date: 'Memory 08',
    caption: '一周年宝宝来找我的房间布置',
    ornamentStyle: 'polaroid',
    aspect: 'portrait',
    objectPosition: '50% 45%',
    heightFraction: 0.42,
    angleRad: 2.15,
    localImage: '/photos/memory-08.jpg',
    fallbackPalette: {
      skyTop: '#161b30',
      skyBottom: '#3c4566',
      accent: '#bfe3fb',
    },
  },
  {
    id: 'memory-09',
    slug: 'first-snow-together',
    title: '第一次一起看雪',
    date: 'Memory 09',
    caption: '我们第一次一起看雪啊',
    ornamentStyle: 'orb',
    aspect: 'portrait',
    objectPosition: '50% 48%',
    heightFraction: 0.28,
    angleRad: -1.35,
    localImage: '/photos/memory-09.jpg',
    fallbackPalette: {
      skyTop: '#0b182c',
      skyBottom: '#2a4668',
      accent: '#d8ecff',
    },
  },
  {
    id: 'memory-10',
    slug: 'santa-baby',
    title: '宝宝的圣诞老人装扮',
    date: 'Memory 10',
    caption: '宝宝的圣诞老人装扮',
    ornamentStyle: 'star',
    aspect: 'portrait',
    objectPosition: '50% 28%',
    heightFraction: 0.17,
    angleRad: 3.12,
    localImage: '/photos/memory-10.jpg',
    fallbackPalette: {
      skyTop: '#240f15',
      skyBottom: '#661f2b',
      accent: '#f5d48c',
    },
  },
];

export function generateSessionSeed(): string {
  const randomPart = Math.floor(Math.random() * 1_000_000)
    .toString(36)
    .padStart(4, '0');
  const timePart = Date.now().toString(36).slice(-4);
  return `xmas-${timePart}-${randomPart}`;
}

export function buildMemoryImageUrl(
  sessionSeed: string,
  slug: string,
  localImage?: string
): { image: string; imageSource: 'remote' | 'local' | 'placeholder' } {
  if (localImage === '') {
    return { image: '', imageSource: 'placeholder' };
  }
  if (localImage) {
    return { image: localImage, imageSource: 'local' };
  }
  const safeSeed = encodeURIComponent(`${sessionSeed}-${slug}`);
  return {
    image: `https://picsum.photos/seed/${safeSeed}/600/800.webp`,
    imageSource: 'remote',
  };
}

export function createMemories(
  sessionSeed: string,
  imageOverrides?: Record<string, string>
): Memory[] {
  const { baseY, height } = TREE_CONFIG;

  return MEMORY_TEMPLATES.map((tpl) => {
    const u = tpl.heightFraction;
    const outerRadius = evaluatePineRadius(u, tpl.angleRad) * 1.11 + 0.24;
    const droop = evaluateBranchDroop(u, 0.96) * 0.55;
    const overrideUrl = imageOverrides?.[tpl.id];
    const { image, imageSource } = overrideUrl
      ? { image: overrideUrl, imageSource: 'local' as const }
      : buildMemoryImageUrl(sessionSeed, tpl.slug, tpl.localImage);

    return {
      id: tpl.id,
      image,
      imageSource,
      title: tpl.title,
      date: tpl.date,
      caption: tpl.caption,
      ornamentStyle: tpl.ornamentStyle,
      aspect: tpl.aspect,
      objectPosition: tpl.objectPosition,
      fallbackPalette: tpl.fallbackPalette,
      position: {
        x: Math.cos(tpl.angleRad) * outerRadius,
        y: baseY + u * height + droop,
        z: Math.sin(tpl.angleRad) * outerRadius,
      },
    };
  });
}

// Stable per-page-lifecycle session seed and memory collection.
// Regenerates cleanly on full page reload, never changes across React re-renders.
const PAGE_SESSION_SEED = generateSessionSeed();
export const SESSION_MEMORIES: Memory[] = createMemories(PAGE_SESSION_SEED);
