// Shapes returned by the backend's RPCs (see docs/BACKEND.md).

export type Snapshot = {
  n: number;
  published_at?: string;
  median_rent_band: number;
  q1_increase_band: number;
  median_increase_band: number;
  q3_increase_band: number;
  above_guideline: number;
  exceeds_declared_units?: boolean;
};

export type Summary = {
  status: "locked" | "unlocked";
  building_id: number;
  n_submitted: number;
  k: number;
  declared_units: number;
  exceeds_declared_units: boolean;
  guideline_pct: number | string;
  /** The count at which results are next published. While locked: when the building unlocks (k, or later if it was unlocked before). */
  next_update_at?: number;
  snapshot?: Snapshot;
};

export type YourBands = { rent_band: number; increase_band: number; above_guideline: boolean };

export type DemoPreview = {
  sample_data: true;
  building: { name: string; city: string; is_demo: true };
  status: "locked" | "unlocked";
  n_submitted: number;
  k: number;
  declared_units: number;
  exceeds_declared_units: boolean;
  guideline_pct: number | string;
  your_bands: YourBands;
  snapshot: Snapshot | null;
};

export type Building = { id: number; name: string; city: string; declared_units: number; k: number; is_demo: boolean };

export type NoticeReading = { current_rent: number | null; new_rent: number | null; effective_date: string | null };
