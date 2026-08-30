export interface ZenScene {
  id: string;
  name: string;
  videoSrc: string;
  description: string;
}

export const ZEN_SCENES: ZenScene[] = [
  {
    id: "canopy",
    name: "Forest Canopy",
    videoSrc: "/assets/scene-canopy.mp4",
    description: "Towering trees against a calm sky",
  },
  {
    id: "river",
    name: "Quiet River",
    videoSrc: "/assets/scene-river.mp4",
    description: "Gentle stream between ancient forest trees",
  },
  {
    id: "treetops",
    name: "Sunlit Treetops",
    videoSrc: "/assets/scene-treetops.mp4",
    description: "Sun rays radiating over green pine treetops",
  },
];
