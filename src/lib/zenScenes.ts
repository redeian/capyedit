export interface ZenScene {
  id: string;
  name: string;
  imageSrc: string;
  description: string;
}

export const ZEN_SCENES: ZenScene[] = [
  {
    id: "forest",
    name: "Sunlit Forest",
    imageSrc: "/assets/wallpaper-forest.jpg",
    description: "Sunlight filtering through evergreen trees",
  },
  {
    id: "mountain-lake",
    name: "Mountain Lake",
    imageSrc: "/assets/wallpaper-mountain-lake.jpg",
    description: "Calm alpine lake reflecting mountain peaks",
  },
  {
    id: "mist-peaks",
    name: "Misty Mountains",
    imageSrc: "/assets/wallpaper-mist-peaks.jpg",
    description: "Soft mist drifting over green mountain ridges",
  },
  {
    id: "meadow",
    name: "Summer Meadow",
    imageSrc: "/assets/wallpaper-meadow.jpg",
    description: "Rolling green meadow under bright daylight",
  },
  {
    id: "starry-mountains",
    name: "Starry Night",
    imageSrc: "/assets/wallpaper-starry-mountains.jpg",
    description: "Cosmic starry sky above snowy mountain peaks",
  },
];
