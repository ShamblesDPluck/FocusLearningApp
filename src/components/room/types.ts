export type RoomCategory =
  | 'desk'
  | 'chair'
  | 'monitor'
  | 'computer'
  | 'keyboard'
  | 'plant'
  | 'books'
  | 'bookshelf'
  | 'lamp'
  | 'poster'
  | 'rug'
  | 'window'
  | 'wall'
  | 'floor'
  | 'decor';

export interface RoomItem {
  id: string;
  name: string;
  category: RoomCategory;
  price: number;
  description: string;
  color: string;
  accent?: string;
  variant: string;
  owned?: boolean;
  placedCount?: number;
}

export interface RoomPlacement {
  instanceId: string;
  itemId: string;
  x: number;
  y: number;
  rotation: number;
  flip: boolean;
  layer: number;
}

export interface RoomCategoryInfo {
  id: RoomCategory;
  name: string;
  shopVisible: boolean;
}

export interface RoomResponse {
  enabled: boolean;
  placements: RoomPlacement[];
  wall: string;
  floor: string;
  dayMode: boolean;
  balance: number;
  inventory: string[];
  items: RoomItem[];
  walls: RoomItem[];
  floors: RoomItem[];
  categories: RoomCategoryInfo[];
  maxPlacements: number;
  updatedAt: string | null;
}
