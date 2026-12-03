export type UserRole = 'caregiver' | 'medical_staff';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  name: string;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  birthdate?: string;
  medicalConditions: string[];
  baselineVitals: {
    heartRate: number;
    temperature: number;
    spo2: number;
  };
  caregiverId: string;
  deviceId: string;
  deviceBattery: number;
  deviceConnected: boolean;
  hrDeviceConnected?: boolean;
  hrDeviceBattery?: number;
  diaperDeviceConnected?: boolean;
  diaperDeviceBattery?: number;
  is_vitals_online?: boolean;
  is_moisture_online?: boolean;
  is_diaper_unclipped?: boolean;
  finger_detected?: boolean;
  lastUpdated: Date;
  assignedCaregiverName?: string; // [NEW] Added for UI display
  doctorsOrders?: DoctorsOrdersData;
  accessLevel?: 'View' | 'Edit' | 'Admin'; // [NEW] Current user's access level for this patient
  illness?: string;
  emergencyContact?: any;
  roomNumber?: string;
  baseline_data?: {
    gender?: string;
    diagnosis?: string;
    ward?: string;
    room?: string;
    bed?: string;
  };
  active_devices?: string[];
  deleted?: boolean;
  archived?: boolean;
  is_archived?: boolean;
  latest_telemetry?: {
    heart_rate?: number;
    temperature?: number;
    spo2?: number;
    moisture?: number;
  };
}


export interface DoctorsOrdersData {
  vitalSignThresholds: {
    heartRateHigh: number;
    heartRateLow: number;
    spo2Floor: number;
    temperatureCeiling: number;
    aiSensitivity: 'low' | 'medium' | 'high';
  };
  medications: Array<{
    id: string;
    name: string;
    dosage: string;
    frequency: string;
    instructions: string;
    prn?: boolean;
    prnCondition?: string;
    refillThreshold?: string;
    times: string[];
  }>;
  activityOrders: {
    turningSchedule?: string;
    turningFrequency?: string;
    turningPattern?: string;
    ambulationGoals?: string;
    dietaryOrders?: string;
    fluidIntakeGoal?: string;
  };
  monitoringOrders: {
    checkupFrequency?: string;
    labSchedule?: string;
    observationFocus?: string;
  };
  calendarEvents: Array<{
    id: string;
    type: 'medication' | 'turning' | 'hygiene' | 'checkup' | 'lab' | 'refill';
    title: string;
    description?: string;
    dateTime: Date;
    recurring?: 'daily' | 'weekly' | 'monthly' | '6months' | 'annually' | 'every2hours' | 'every4hours';
    color: string;
  }>;
}

export interface VitalSign {
  id: string;
  patientId: string;
  timestamp: Date;
  heartRate: number;
  temperature: number;
  spo2: number;
  moistureLevel: number;
  is_obstructed?: boolean;
}

export interface Alert {
  id: string;
  patientId: string;
  type: 'bedwetting' | 'vital_signs' | 'device' | 'anomaly';
  severity: 'normal' | 'warning' | 'critical';
  title: string;
  message: string;
  timestamp: Date;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
}

export interface Event {
  id: string;
  patientId: string;
  type: 'bedwetting' | 'vital_change' | 'anomaly';
  timestamp: Date;
  data: Record<string, any>;
  confidence?: number;
}

export interface ThresholdConfig {
  patientId: string;
  heartRateMin: number;
  heartRateMax: number;
  temperatureMin: number;
  temperatureMax: number;
  spo2Min: number;
  moistureThreshold: number;
}
