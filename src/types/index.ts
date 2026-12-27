export type PowertrainType = 'petrol_na' | 'petrol_turbo' | 'hybrid' | 'diesel' | 'ev';

export type PowertrainFilter = 'all' | 'petrol_na' | 'petrol_turbo' | 'hybrid_diesel' | 'ev';

export type BodyType = 'kei' | 'hatchback' | 'sedan' | 'fastback' | 'suv' | 'mpv' | 'pickup';

export type Drivetrain = 'FWD' | 'RWD' | 'AWD' | '4WD';

export type TransmissionType = 'CVT' | 'Auto' | 'DCT' | 'DSG' | 'Manual' | 'SingleSpeed';

export type AspirationType = 'na' | 'single_turbo' | 'twin_turbo' | 'supercharger';

export type TireCompound = 'street' | 'semi_slick' | 'drag_slick';

export type WeightStage = 0 | 1 | 2;

export type HybridMap = 'eco' | 'normal' | 'sport_plus';

export type EvInverterMap = 'eco' | 'normal' | 'sport_plus' | 'ludicrous';

export type RegenLevel = 'low' | 'medium' | 'high';

export type IceSoundProfile =
  | 'stock_oem'
  | 'vtec_screamer'
  | 'straight_pipe'
  | 'big_turbo_flutter'
  | 'deep_v6_boxer'
  | 'turbodiesel_spool';

export type EvSoundProfile =
  | 'stealth_silent'
  | 'hyper_ev_turbine'
  | 'n_active_exhaust';

export type SoundProfile = IceSoundProfile | EvSoundProfile;

export interface SoundProfileMeta {
  id: SoundProfile;
  name: string;
  badge: string;
  description: string;
  forEv: boolean;
}

export type GrilleStyle = 'slat' | 'mesh' | 'ev_closed' | 'rugged';

export type SpoilerStyle = 'none' | 'lip' | 'roof' | 'gt';

export type WheelStyle =
  | 'five_spoke'
  | 'y_spoke'
  | 'ev_turbine'
  | 'mini_classic'
  | 'all_terrain';

export type DesignSignature =
  | 'proton_s70_na'
  | 'proton_s70_rs'
  | 'proton_x50'
  | 'proton_x70'
  | 'proton_saga'
  | 'proton_classic'
  | 'proton_r3_wira'
  | 'perodua_myvi'
  | 'perodua_kancil'
  | 'perodua_modern'
  | 'nissan_almera'
  | 'honda_civic_city'
  | 'honda_type_r'
  | 'toyota_hilux_grs'
  | 'toyota_gr'
  | 'toyota_modern'
  | 'mazda_kodo'
  | 'chery_jaecoo'
  | 'vw_gti'
  | 'ev_byd'
  | 'ev_malaysian'
  | 'ev_tesla'
  | 'ev_brabus_zeekr'
  | 'ev_ioniq_5n';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type SteeringMode = 'pads' | 'wheel';

export type GameMode = 'highway' | 'zero_to_100' | 'quarter_mile' | 'sepang';

export type CarGroup = 'national' | 'global_ice_hybrid' | 'ev';

export interface CarVisualProfile {
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  groundClearance: number;
  wheelRadius: number;
  wheelWidth: number;
  grilleStyle: GrilleStyle;
  spoiler: SpoilerStyle;
  exhaustCount: 0 | 1 | 2 | 4;
  lightbarFront: boolean;
  lightbarRear: boolean;
  widebody: boolean;
  bodykit: boolean;
  caliperColor: string;
  accentColor: string;
  roofColor?: string;
  designSignature?: DesignSignature;
  wheelStyle?: WheelStyle;
  hoodScoop?: boolean;
  floatingRoofC?: boolean;
  tripleCenterExhaust?: boolean;
}

export interface CarSpec {
  id: string;
  name: string;
  shortName: string;
  brand: string;
  group: CarGroup;
  tag: string;
  description: string;
  bodyType: BodyType;
  powertrain: PowertrainType;
  displacementCc: number;
  cylinders: number;
  motorKw: number;
  stockBoostBar: number;
  hp: number;
  ps?: number;
  torqueNm: number;
  weightKg: number;
  drivetrain: Drivetrain;
  transmission: TransmissionType;
  gears: number;
  redlineRpm: number;
  stock0to100s: number;
  dragCd: number;
  frontalAreaM2: number;
  priceRm: number;
  starterUnlocked?: boolean;
  defaultColor: string;
  defaultPlate: string;
  hasSimulatedEShift?: boolean;
  glbUrl?: string;
  visual: CarVisualProfile;
}

export interface TuningConfig {
  displacementCc: number;
  aspiration: AspirationType;
  boostBar: number;
  hybridMap: HybridMap;
  motorBoostKw: number;
  evMap: EvInverterMap;
  regenLevel: RegenLevel;
  awdSwap: boolean;
  manualMode: boolean;
  tires: TireCompound;
  weightStage: WeightStage;
  soundProfile: SoundProfile;
}

export interface CarCustomization {
  paintHex: string;
  plate: string;
  tuning: TuningConfig;
}

export interface PersonalRecords {
  best0to100s: number | null;
  best0to200s: number | null;
  bestQuarterMileS: number | null;
  bestQuarterMileTrapKmh: number | null;
  bestHighwayScore: number | null;
  bestSepangLapS: number | null;
}

export interface UserSettings {
  graphics: GraphicsQuality;
  timeOfDay: TimeOfDay;
  steeringMode: SteeringMode;
  soundEnabled: boolean;
  racingLine: boolean;
}

export interface SaveData {
  version: 1;
  rmBalance: number;
  tngBalance: number;
  freePlayUnlockAll: boolean;
  selectedCarId: string;
  unlockedCarIds: string[];
  customizations: Record<string, CarCustomization>;
  records: PersonalRecords;
  settings: UserSettings;
}

export interface PaintPreset {
  name: string;
  hex: string;
}

export interface PowertrainTheme {
  label: string;
  shortLabel: string;
  hex: string;
  badgeClass: string;
  ringColor: number;
}
