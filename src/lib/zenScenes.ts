export interface ZenScene {
  id: string;
  name: string;
  videoSrc: string;
  description: string;
}

export const ZEN_SCENES: ZenScene[] = [
  {
    id: "waterfall",
    name: "Lush Waterfall",
    videoSrc: "/assets/scene-waterfall.mp4",
    description: "Waterfall cascading over forest rocks",
  },
  {
    id: "night-park",
    name: "Night Park",
    videoSrc: "/assets/scene-night-park.mp4",
    description: "Night park with streetlights and trees",
  },
  {
    id: "space",
    name: "Stars in Space",
    videoSrc: "/assets/scene-space.mp4",
    description: "Stars moving slowly through deep space",
  },
  {
    id: "meadow",
    name: "Countryside Meadow",
    videoSrc: "/assets/scene-meadow.mp4",
    description: "Sunny meadow with grass and wildflowers",
  },
  {
    id: "mountains",
    name: "Green Mountains",
    videoSrc: "/assets/scene-mountains.mp4",
    description: "Mist drifting over lush green mountain peaks",
  },
];
