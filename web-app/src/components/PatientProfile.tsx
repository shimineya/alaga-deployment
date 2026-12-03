
import React, { useState, useEffect } from 'react';
import { Patient, Alert, VitalSign } from '../types';
import { generateMockVitalSigns } from '../lib/mock-data';
import { formatBirthdateDisplay } from '../lib/dateUtils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { SmartDiaperEvents } from './patient/SmartDiaperEvents';
import { CareLogs } from './patient/CareLogs';
import { AlertHistory } from './patient/AlertHistory';
import { CaregiverManagement } from './CaregiverManagement';
import { Input } from './ui/input';
import { toast } from 'sonner';

import {
  ArrowLeft,
  Heart,
  Thermometer,
  Activity,
  Droplets,
  Phone,
  User,
  Pill,
  FileText,
  Download,
  Battery,
  Wifi,
  WifiOff,
  AlertCircle,
  TrendingUp,
  Clock,
  ClipboardList,
  Loader2,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react';

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';

interface PatientProfileProps {
  patient: Patient;
  onBack: () => void;
  caregiverName?: string;
  // currentUserAccessLevel is now implicitly part of patient prop or should be passed?
  // Since we updated Patient interface, patient.accessLevel should be available.
  initialTab?: string; // [NEW] Allow setting the starting tab
  onRefresh?: () => void;
}

export const PatientProfile: React.FC<PatientProfileProps> = ({ patient: initialPatient, onBack, caregiverName, initialTab = "overview", onRefresh }) => {
  const [patient, setPatient] = useState<Patient>(initialPatient);
  const [vitalSigns, setVitalSigns] = useState<VitalSign[]>([]);
  const [timeRange, setTimeRange] = useState<'day' | 'week' | 'month'>('day');

  // Sync state with prop
  useEffect(() => {
    setPatient(initialPatient);
  }, [initialPatient]);

  // Edit details state (Non-identifying details only; Name, Age, DOB, Gender are locked)
  const [isEditing, setIsEditing] = useState(false);
  const [editIllness, setEditIllness] = useState('');
  const [editConditions, setEditConditions] = useState('');
  const [editEmergencyContact, setEditEmergencyContact] = useState('');
  const [editCareNotes, setEditCareNotes] = useState('');
  const [editWard, setEditWard] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editBed, setEditBed] = useState('');
  const [editTopology, setEditTopology] = useState<{ name: string; rooms: { name: string; beds: { name: string; patientId: number | null }[] }[] }[]>([]);
  const [showWardSuggestions, setShowWardSuggestions] = useState(false);
  const [showRoomSuggestions, setShowRoomSuggestions] = useState(false);
  const [showBedSuggestions, setShowBedSuggestions] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isResettingDiaper, setIsResettingDiaper] = useState(false);

  const handleMarkDiaperChanged = async () => {
    try {
      setIsResettingDiaper(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`https://alaga-backend.onrender.com/api/caregiver/patients/${patient.id}/diaper-change`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("Diaper changed! Wetness reset to 0% (DRY).");
        setPatient((prev: any) => ({
          ...prev,
          moisture: 0,
          moisture_value: 0,
          latest_telemetry: {
            ...(prev.latest_telemetry || {}),
            moisture: 0
          }
        }));
        setVitalSigns(prev => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          return [
            ...prev,
            {
              ...last,
              id: `v-live-${Date.now()}`,
              timestamp: new Date(),
              moistureLevel: 0
            }
          ];
        });
        if (onRefresh) onRefresh();
      } else {
        toast.error(data.message || "Failed to reset diaper wetness.");
      }
    } catch {
      toast.error("Network error resetting diaper wetness.");
    } finally {
      setIsResettingDiaper(false);
    }
  };

  const handleStartEdit = async () => {
    const bData = (patient as any).baseline_data || {};
    setEditIllness(patient.illness || bData.diagnosis || '');
    setEditConditions(patient.medicalConditions?.join(', ') || (Array.isArray(bData.medicalConditions) ? bData.medicalConditions.join(', ') : ''));
    setEditCareNotes(bData.careNotes || '');
    setEditWard(bData.ward || '');
    setEditRoom(bData.room || patient.roomNumber || '');
    setEditBed(bData.bed || '');
    
    let contactStr = '';
    const rawContact = patient.emergencyContact || bData.emergencyContact;
    if (rawContact) {
      if (typeof rawContact === 'string') {
        contactStr = rawContact;
      } else {
        const parts = [];
        if (rawContact.name) parts.push(rawContact.name);
        if (rawContact.relationship) parts.push(`(${rawContact.relationship})`);
        if (rawContact.phone) parts.push(`- ${rawContact.phone}`);
        contactStr = parts.join(' ');
      }
    }
    setEditEmergencyContact(contactStr);
    setIsEditing(true);

    try {
      const token = localStorage.getItem('token');
      const facName = (patient as any).facility_name;
      const query = facName ? `?facility_name=${encodeURIComponent(facName)}` : '';
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/caregiver/facility-topology${query}`, {
        headers: { ...(token ? { 'Authorization': `Bearer ${token}` } : {}) }
      });
      const data = await res.json();
      if (data.success && data.data && Array.isArray(data.data.topology)) {
        setEditTopology(data.data.topology);
      } else {
        setEditTopology([]);
      }
    } catch {
      setEditTopology([]);
    }
  };

  const matchedEditWard = editTopology.find(
    w => w.name.trim().toLowerCase() === editWard.trim().toLowerCase()
  );
  const editWardSuggestions = editTopology.filter(
    w => !editWard.trim() || w.name.toLowerCase().includes(editWard.trim().toLowerCase())
  );
  const editRoomSuggestions = (matchedEditWard ? matchedEditWard.rooms : []).filter(
    r => !editRoom.trim() || r.name.toLowerCase().includes(editRoom.trim().toLowerCase())
  );
  const matchedEditRoom = matchedEditWard?.rooms.find(
    r => r.name.trim().toLowerCase() === editRoom.trim().toLowerCase()
  );
  const editBedSuggestions = (matchedEditRoom ? matchedEditRoom.beds : []).filter(
    b => !editBed.trim() || b.name.toLowerCase().includes(editBed.trim().toLowerCase())
  );

  const handleSaveEdit = async () => {
    setIsSaving(true);
    try {
      const isMock = patient.id.startsWith('p');
      const token = localStorage.getItem('token');
      const patIdNum = Number(String((patient as any).patient_id || patient.id).replace(/\D/g, ''));
      const isFacilityPatient = !!((patient as any).facility_name || (patient as any).facility_id || editTopology.length > 0);

      if (isFacilityPatient && editTopology.length > 0) {
        if (!editWard.trim() || !editRoom.trim() || !editBed.trim()) {
          toast.error('Ward Name, Room Name, and Bed Name are required for facility patients.');
          setIsSaving(false);
          return;
        }
        if (!matchedEditWard) {
          toast.error(`Ward "${editWard}" is not registered in this facility. Please choose a registered Ward.`);
          setIsSaving(false);
          return;
        }
        if (!matchedEditRoom) {
          toast.error(`Room "${editRoom}" is not registered under Ward "${matchedEditWard.name}".`);
          setIsSaving(false);
          return;
        }
        const matchedBed = matchedEditRoom.beds.find(b => b.name.trim().toLowerCase() === editBed.trim().toLowerCase());
        if (!matchedBed) {
          toast.error(`Bed "${editBed}" is not registered under Room "${matchedEditRoom.name}".`);
          setIsSaving(false);
          return;
        }
        if (matchedBed.patientId && Number(matchedBed.patientId) !== patIdNum) {
          toast.error(`Bed "${matchedBed.name}" in Room "${matchedEditRoom.name}" is already occupied.`);
          setIsSaving(false);
          return;
        }
      } else if (!editRoom.trim()) {
        toast.error('Room name cannot be empty.');
        setIsSaving(false);
        return;
      }
      
      const newConditions = editConditions ? editConditions.split(',').map(c => c.trim()).filter(Boolean) : [];
      
      if (!isMock && token) {
        const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/caregiver/patients/${patient.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            illness: editIllness || null,
            diagnosis: editIllness || null,
            medicalCondition: editIllness || null,
            medicalConditions: newConditions,
            emergencyContact: editEmergencyContact || null,
            careNotes: editCareNotes || null,
            ward: editWard.trim() || undefined,
            room: editRoom.trim() || undefined,
            bed: editBed.trim() || undefined
          })
        });
        const data = await response.json();
        if (!data.success) {
          throw new Error(data.message || 'Failed to update patient record.');
        }
      }
      
      // Update local state
      setPatient((prev: any) => ({
        ...prev,
        illness: editIllness || undefined,
        medicalConditions: newConditions,
        emergencyContact: editEmergencyContact || undefined,
        roomNumber: editRoom.trim() || prev.roomNumber,
        baseline_data: {
          ...(prev.baseline_data || {}),
          diagnosis: editIllness || undefined,
          medicalConditions: newConditions,
          emergencyContact: editEmergencyContact || undefined,
          careNotes: editCareNotes || undefined,
          ward: editWard.trim() || prev.baseline_data?.ward,
          room: editRoom.trim() || prev.baseline_data?.room,
          bed: editBed.trim() || prev.baseline_data?.bed
        }
      }));
      
      toast.success('Patient details updated successfully.');
      setIsEditing(false);
      onRefresh?.();
      window.dispatchEvent(new CustomEvent('alaga_manual_refresh'));
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to update patient.');
    } finally {
      setIsSaving(false);
    }
  };

  // Load Vitals from Backend
  useEffect(() => {
    let isMounted = true;
    const patId = String((patient as any).patient_id || patient.id).replace(/\D/g, '') || String(patient.id);

    const fetchVitals = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token || !patId) return;

        const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/sensor/history/${patId}?timeframe=${timeRange}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (isMounted && data.success && Array.isArray(data.history)) {
          if (data.history.length > 0) {
            setVitalSigns(data.history.map((row: any, idx: number) => ({
              id: `v-${idx}-${new Date(row.recorded_at).getTime()}`,
              patientId: String(patient.id || (patient as any)?.patient_id || ''),
              timestamp: new Date(row.recorded_at),
              heartRate: Number(row.heart_rate) || 0,
              temperature: Number(row.temperature) || 0,
              spo2: Number(row.spo2) || 0,
              moistureLevel: Number(row.moisture_value ?? row.moisture) || 0,
              is_obstructed: !!row.is_obstructed,
            })));
          } else if ((patient as any)?.latest_telemetry) {
            const telem = (patient as any).latest_telemetry;
            if (telem.heart_rate || telem.temperature || telem.spo2 || telem.moisture || telem.moisture_value || telem.is_obstructed) {
              setVitalSigns([{
                id: `v-telem-${Date.now()}`,
                patientId: String(patient.id || (patient as any)?.patient_id || ''),
                timestamp: new Date(telem.recorded_at || Date.now()),
                heartRate: Number(telem.heart_rate) || 0,
                temperature: Number(telem.temperature) || 0,
                spo2: Number(telem.spo2) || 0,
                moistureLevel: Number(telem.moisture ?? telem.moisture_value) || 0,
                is_obstructed: !!telem.is_obstructed,
              }]);
            }
          }
        }
      } catch (err) {
        console.error('Error fetching live vitals:', err);
      }
    };

    fetchVitals();
    const interval = setInterval(fetchVitals, 3000); // Live poll every 3 seconds

    const fetchPatientDetails = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token || !patId) return;
        const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/caregiver/patients/${patId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (isMounted && data.success && data.data) {
          const pData = data.data;
          setPatient((prev: any) => ({
            ...prev,
            ...pData,
            id: String(pData.patient_id || prev.id),
            name: pData.name || prev.name,
            paired_devices: pData.paired_devices || [],
            devices: pData.paired_devices || [],
            vital_device_sn: pData.vital_device_sn || null,
            diaper_device_sn: pData.diaper_device_sn || null,
            is_online: Boolean(pData.is_online),
            isOnline: Boolean(pData.is_online),
            deviceConnected: Boolean(pData.is_online),
            is_vitals_online: Boolean(pData.is_vitals_online),
            is_moisture_online: Boolean(pData.is_moisture_online),
          }));
        }
      } catch (_) {}
    };

    const handleRealtimeTelemetry = (e: any) => {
      const detail = e?.detail;
      if (!detail) return;
      if (detail.type === 'system_data_update' || detail.type === 'assignment_update') {
        fetchPatientDetails();
        fetchVitals();
        return;
      }
      if (detail.type === 'device_status_update' || detail.type === 'patient_telemetry_update') {
        const updatePatientId = String(detail.patient_id || detail.patientId || '');
        const sn = String(detail.serial_number || detail.serialNumber || '');
        const action = detail.action;
        const isPermanentUnpair = action === 'unpair_permanent' || detail.assigned_patient_id === null;
        const isStandby = action === 'unpair_change' || detail.status === 'STANDBY';
        const isAct = !isPermanentUnpair && !isStandby && (detail.status === 'ACTIVE' || detail.device_status === 'ACTIVE');
        const isVS = sn.startsWith('VS-') || detail.device_type === 'vitals' || String(detail.device_name || '').toLowerCase().includes('vital');
        const isSD = sn.startsWith('SD-') || detail.device_type === 'moisture' || String(detail.device_name || '').toLowerCase().includes('diaper');

        const matchesPatient = !updatePatientId || updatePatientId === patId || ((patient as any)?.paired_devices || []).some((d: any) => d.serial_number === sn);
        if (matchesPatient) {
          const rawHr = detail.heart_rate !== undefined ? detail.heart_rate : detail.latest_telemetry?.heart_rate;
          const rawTemp = detail.temperature !== undefined ? detail.temperature : detail.latest_telemetry?.temperature;
          const rawSp = detail.spo2 !== undefined ? detail.spo2 : detail.latest_telemetry?.spo2;
          const rawMoist = detail.moisture !== undefined ? detail.moisture : (detail.latest_telemetry?.moisture ?? detail.latest_telemetry?.moisture_value);
          const ts = new Date(detail.recorded_at || detail.timestamp || Date.now());

          if (isMounted) {
            setPatient((prev: any) => {
              let paired = [...(prev?.paired_devices || [])];
              if (isPermanentUnpair && sn) {
                paired = paired.filter((d: any) => d.serial_number !== sn);
              } else if (sn) {
                const exists = paired.some((d: any) => d.serial_number === sn);
                if (exists) {
                  paired = paired.map((d: any) => d.serial_number === sn ? {
                    ...d,
                    status: isStandby ? 'STANDBY' : (detail.status || d.status),
                    is_online: isAct,
                    battery_level: detail.battery_level !== undefined ? detail.battery_level : d.battery_level,
                    signal_strength: detail.signal_strength || d.signal_strength
                  } : d);
                } else if ((action === 'pair' || action === 'assign' || isAct) && updatePatientId === patId) {
                  paired.push({
                    serial_number: sn,
                    device_name: detail.device_name || (isSD ? 'Smart Diaper Moisture Sensor' : 'Vital Signs Sensor'),
                    status: detail.status || 'ACTIVE',
                    is_online: isAct,
                    battery_level: detail.battery_level ?? 100,
                    signal_strength: detail.signal_strength || 'Good'
                  });
                }
              }

              const isVOnline = (isPermanentUnpair || isStandby) && isVS
                ? paired.some((d: any) => (d.status === 'ACTIVE' && d.is_online !== false) && (String(d.serial_number).startsWith('VS-') || String(d.device_name).toLowerCase().includes('vital')))
                : (isVS ? isAct : (detail.is_vitals_active !== undefined ? !!detail.is_vitals_active : prev?.is_vitals_online));

              const isMOnline = (isPermanentUnpair || isStandby) && isSD
                ? paired.some((d: any) => (d.status === 'ACTIVE' && d.is_online !== false) && (String(d.serial_number).startsWith('SD-') || String(d.device_name).toLowerCase().includes('diaper') || String(d.device_name).toLowerCase().includes('moisture')))
                : (isSD ? isAct : (detail.is_moisture_active !== undefined ? !!detail.is_moisture_active : prev?.is_moisture_online));

              const nextVitalSn = isPermanentUnpair && prev?.vital_device_sn === sn ? null : prev?.vital_device_sn;
              const nextDiaperSn = isPermanentUnpair && prev?.diaper_device_sn === sn ? null : prev?.diaper_device_sn;

              const isTapeUnplugged = detail.is_diaper_unclipped === true || detail.tape_connected === false || detail.latest_telemetry?.is_diaper_unclipped === true || detail.latest_telemetry?.tape_connected === false || (rawMoist !== undefined && rawMoist !== null && Number(rawMoist) < 0);
              const isFinger = detail.finger_detected !== undefined ? !!detail.finger_detected : (detail.latest_telemetry?.finger_detected !== undefined ? !!detail.latest_telemetry?.finger_detected : undefined);
              const isObs = detail.is_obstructed !== undefined ? !!detail.is_obstructed : (detail.latest_telemetry?.is_obstructed !== undefined ? !!detail.latest_telemetry?.is_obstructed : undefined);
              const existingTelem = prev?.latest_telemetry || {};

              return {
                ...prev,
                vital_device_sn: nextVitalSn,
                diaper_device_sn: nextDiaperSn,
                paired_devices: paired,
                devices: paired,
                is_online: isVOnline || isMOnline,
                isOnline: isVOnline || isMOnline,
                deviceConnected: isVOnline || isMOnline,
                is_vitals_online: isVOnline,
                is_moisture_online: isMOnline,
                is_diaper_unclipped: isMOnline ? (isSD ? isTapeUnplugged : !!prev?.is_diaper_unclipped) : false,
                latest_telemetry: {
                  ...existingTelem,
                  heart_rate: isVOnline ? (rawHr !== undefined && rawHr !== null && (!isSD || Number(rawHr) > 0) ? Number(rawHr) : existingTelem.heart_rate) : 0,
                  temperature: isVOnline ? (rawTemp !== undefined && rawTemp !== null && (!isSD || Number(rawTemp) > 0) ? Number(rawTemp) : existingTelem.temperature) : 0,
                  spo2: isVOnline ? (rawSp !== undefined && rawSp !== null && (!isSD || Number(rawSp) > 0) ? Number(rawSp) : existingTelem.spo2) : 0,
                  moisture: isMOnline ? (isSD && isTapeUnplugged ? -1 : (rawMoist !== undefined && rawMoist !== null ? Number(rawMoist) : existingTelem.moisture)) : 0,
                  is_diaper_unclipped: isMOnline ? (isSD ? isTapeUnplugged : !!existingTelem.is_diaper_unclipped) : false,
                  tape_connected: isMOnline ? (isSD ? !isTapeUnplugged : existingTelem.tape_connected !== false) : true,
                  finger_detected: isVOnline && isFinger !== undefined ? isFinger : false,
                  is_obstructed: isVOnline && (isObs !== undefined ? isObs : (isSD ? !!existingTelem.is_obstructed : false)),
                  recorded_at: detail.recorded_at || detail.timestamp || new Date().toISOString()
                }
              };
            });

            if (rawHr !== undefined || rawTemp !== undefined || rawSp !== undefined || rawMoist !== undefined || detail.is_diaper_unclipped !== undefined || detail.tape_connected !== undefined) {
              const isVOnline = isVS ? isAct : (detail.is_vitals_active !== undefined ? !!detail.is_vitals_active : (patient as any)?.is_vitals_online);
              const isMOnline = isSD ? isAct : (detail.is_moisture_active !== undefined ? !!detail.is_moisture_active : (patient as any)?.is_moisture_online);
              const isTapeUnplugged = detail.is_diaper_unclipped === true || detail.tape_connected === false || detail.latest_telemetry?.is_diaper_unclipped === true || detail.latest_telemetry?.tape_connected === false || (rawMoist !== undefined && rawMoist !== null && Number(rawMoist) < 0);
              const isObsEvent = detail.is_obstructed !== undefined ? !!detail.is_obstructed : (detail.latest_telemetry?.is_obstructed !== undefined ? !!detail.latest_telemetry?.is_obstructed : undefined);
              setVitalSigns(prev => {
                const prevVital = prev[prev.length - 1];
                const finalHr = isVOnline ? (rawHr !== undefined && rawHr !== null && (!isSD || Number(rawHr) > 0) ? Number(rawHr) : (prevVital?.heartRate ?? 0)) : 0;
                const finalTemp = isVOnline ? (rawTemp !== undefined && rawTemp !== null && (!isSD || Number(rawTemp) > 0) ? Number(rawTemp) : (prevVital?.temperature ?? 0)) : 0;
                const finalSp = isVOnline ? (rawSp !== undefined && rawSp !== null && (!isSD || Number(rawSp) > 0) ? Number(rawSp) : (prevVital?.spo2 ?? 0)) : 0;
                const finalMoist = isMOnline ? (isSD && isTapeUnplugged ? -1 : (rawMoist !== undefined && rawMoist !== null ? Number(rawMoist) : (prevVital?.moistureLevel ?? 0))) : 0;

                return [
                  ...prev,
                  {
                    id: `v-live-${ts.getTime()}`,
                    patientId: String(patient.id || (patient as any)?.patient_id || ''),
                    timestamp: ts,
                    heartRate: finalHr,
                    temperature: finalTemp,
                    spo2: finalSp,
                    moistureLevel: finalMoist,
                    is_obstructed: isVOnline && (isObsEvent !== undefined ? isObsEvent : (isSD ? !!(prevVital as any)?.is_obstructed : false)),
                  }
                ];
              });
            }
          }
        }
      }
    };

    const handleManualRefresh = () => {
      fetchPatientDetails();
      fetchVitals();
    };

    window.addEventListener('alaga_alert_update', handleRealtimeTelemetry);
    window.addEventListener('alaga_manual_refresh', handleManualRefresh);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('alaga_alert_update', handleRealtimeTelemetry);
      window.removeEventListener('alaga_manual_refresh', handleManualRefresh);
    };
  }, [patient.id, (patient as any).patient_id, timeRange]);

  const latestHistoryVital = vitalSigns.length > 0 ? vitalSigns[vitalSigns.length - 1] : null;
  const latestTelem = (patient as any)?.latest_telemetry;
  const effectiveHr = latestHistoryVital ? latestHistoryVital.heartRate : (latestTelem?.heart_rate ?? (patient as any)?.heart_rate ?? (patient as any)?.heartRate);
  const effectiveTemp = latestHistoryVital ? latestHistoryVital.temperature : (latestTelem?.temperature ?? (patient as any)?.temperature);
  const effectiveSpo2 = latestHistoryVital ? latestHistoryVital.spo2 : (latestTelem?.spo2 ?? (patient as any)?.spo2);
  const effectiveMoist = latestHistoryVital ? latestHistoryVital.moistureLevel : (latestTelem?.moisture ?? latestTelem?.moisture_value ?? (patient as any)?.moisture_value ?? (patient as any)?.moisture);

  const latestVital = (effectiveHr !== undefined && effectiveHr !== null) || (effectiveTemp !== undefined && effectiveTemp !== null) || (effectiveSpo2 !== undefined && effectiveSpo2 !== null) || (effectiveMoist !== undefined && effectiveMoist !== null)
    ? {
        id: latestHistoryVital?.id || 'v-latest',
        timestamp: latestHistoryVital?.timestamp || (latestTelem?.recorded_at ? new Date(latestTelem.recorded_at) : new Date()),
        heartRate: effectiveHr !== null && effectiveHr !== undefined ? Number(effectiveHr) : 0,
        temperature: effectiveTemp !== null && effectiveTemp !== undefined ? Number(effectiveTemp) : 0,
        spo2: effectiveSpo2 !== null && effectiveSpo2 !== undefined ? Number(effectiveSpo2) : 0,
        moistureLevel: effectiveMoist !== null && effectiveMoist !== undefined ? Number(effectiveMoist) : 0,
        is_obstructed: latestHistoryVital ? !!(latestHistoryVital as any).is_obstructed : !!latestTelem?.is_obstructed,
      }
    : null;

  // Logic for Vital Reports Tab
  const getFilteredVitals = () => {
    const now = Date.now();
    const ranges = {
      day: 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000,
      month: 30 * 24 * 60 * 60 * 1000,
    };
    return vitalSigns.filter(v => now - v.timestamp.getTime() < ranges[timeRange]);
  };

  const chartData = getFilteredVitals().map(v => ({
    time: v.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    heartRate: v.heartRate,
    temperature: v.temperature,
    spo2: v.spo2,
    moisture: v.moistureLevel,
  }));

  // Logic for Overview Diagnosis
  const getSuggestedDiagnosis = () => {
    const suggestions = [];
    if (patient.medicalConditions.includes('Diabetes')) suggestions.push('Continue blood glucose monitoring every 4 hours');
    if (patient.medicalConditions.includes('Hypertension')) suggestions.push('Monitor blood pressure twice daily');
    if (latestVital && latestVital.heartRate > patient.baselineVitals.heartRate + 10) suggestions.push('Elevated heart rate detected - consider ECG if persistent');
    if (latestVital && latestVital.spo2 < 95) suggestions.push('Low oxygen saturation - consider oxygen therapy consultation');
    if (patient.medicalConditions.includes('Nocturnal Enuresis') || patient.medicalConditions.includes('Incontinence')) suggestions.push('Scheduled toileting every 2-3 hours during daytime');
    return suggestions;
  };

  const downloadReport = () => {
    // Mock download logic
    alert("Downloading Patient Report...");
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h2 className="text-2xl font-bold text-slate-800">{patient.name}</h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <span className="font-semibold text-slate-700">{patient.age} years old</span>
              <span>•</span>
              <span>DOB: {formatBirthdateDisplay(patient.birthdate)}</span>
              <span>•</span>
              <span>Room {patient.roomNumber || 'N/A'}</span>
              <span>•</span>
              <Badge variant="outline" className={((patient as any).is_online ?? (patient as any).isOnline ?? patient.deviceConnected) ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500'}>
                {((patient as any).is_online ?? (patient as any).isOnline ?? patient.deviceConnected) ? 'Online' : 'Offline'}
              </Badge>
              {patient.accessLevel && (
                <Badge variant="secondary" className="ml-2">
                  {patient.accessLevel} Access
                </Badge>
              )}
            </div>
          </div>
        </div>
        <Button variant="outline" onClick={downloadReport} className="cursor-pointer font-medium">
          <Download className="w-4 h-4 mr-2" />
          Download Report
        </Button>
      </div>

      <Tabs defaultValue={initialTab} className="w-full">
        <TabsList className="flex w-full justify-start border-b border-slate-200 bg-transparent h-auto p-0 space-x-6 overflow-x-auto scrollbar-none">
          <TabsTrigger
            value="overview"
            className="cursor-pointer rounded-none border-b-2 border-transparent data-[state=active]:!border-primary data-[state=active]:!text-accent-foreground data-[state=active]:!bg-accent data-[state=active]:!shadow-none px-4 py-3 bg-transparent font-medium text-slate-500 hover:text-accent-foreground hover:bg-accent transition-colors"
          >
            Overview
          </TabsTrigger>
          <TabsTrigger
            value="vitals"
            className="cursor-pointer rounded-none border-b-2 border-transparent data-[state=active]:!border-primary data-[state=active]:!text-accent-foreground data-[state=active]:!bg-accent data-[state=active]:!shadow-none px-4 py-3 bg-transparent font-medium text-slate-500 hover:text-accent-foreground hover:bg-accent transition-colors"
          >
            Vitals History
          </TabsTrigger>
          <TabsTrigger
            value="diaper"
            className="cursor-pointer rounded-none border-b-2 border-transparent data-[state=active]:!border-primary data-[state=active]:!text-accent-foreground data-[state=active]:!bg-accent data-[state=active]:!shadow-none px-4 py-3 bg-transparent font-medium text-slate-500 hover:text-accent-foreground hover:bg-accent transition-colors"
          >
            Smart Diaper
          </TabsTrigger>
          <TabsTrigger
            value="logs"
            className="cursor-pointer rounded-none border-b-2 border-transparent data-[state=active]:!border-primary data-[state=active]:!text-accent-foreground data-[state=active]:!bg-accent data-[state=active]:!shadow-none px-4 py-3 bg-transparent font-medium text-slate-500 hover:text-accent-foreground hover:bg-accent transition-colors"
          >
            Care Logs
          </TabsTrigger>
          <TabsTrigger
            value="alerts"
            className="cursor-pointer rounded-none border-b-2 border-transparent data-[state=active]:!border-primary data-[state=active]:!text-accent-foreground data-[state=active]:!bg-accent data-[state=active]:!shadow-none px-4 py-3 bg-transparent font-medium text-slate-500 hover:text-accent-foreground hover:bg-accent transition-colors"
          >
            Alerts
          </TabsTrigger>
        </TabsList>

        {/* TAB: OVERVIEW */}
        <TabsContent value="overview" className="space-y-6 mt-6">
          {/* Quick Vitals Grid - Breathe & Glow Design System */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {/* Heart Rate Card */}
            {(() => {
              const pairedDevs = ((patient as any).paired_devices || (patient as any).devices || []) as any[];
              const isDevOnline = !!((patient as any).is_online ?? (patient as any).isOnline ?? patient.deviceConnected);
              const isVitalsOnline = (patient as any).is_vitals_online !== undefined 
                ? !!(patient as any).is_vitals_online 
                : pairedDevs.some((d: any) => (d.status === 'ACTIVE' || d.is_online) && (String(d.serial_number || '').startsWith('VS-') || String(d.device_name || '').toLowerCase().includes('vital') || (!String(d.serial_number || '').startsWith('SD-') && !String(d.device_name || '').toLowerCase().includes('diaper') && !String(d.device_name || '').toLowerCase().includes('moisture'))));
              const effectiveVitalsOnline = isVitalsOnline || (pairedDevs.length === 0 && isDevOnline);

              const hr = latestVital ? Math.round(latestVital.heartRate) : null;
              const isFingerOnSensor = !!(latestTelem?.finger_detected);
              const isCalibrating = effectiveVitalsOnline && isFingerOnSensor && (hr === 0 || hr === null);
              const isObstructed = effectiveVitalsOnline && !isCalibrating && !!(latestTelem?.is_obstructed || (latestVital as any)?.is_obstructed) && (hr === 0 || hr === null);
              const isMisaligned = effectiveVitalsOnline && !isCalibrating && (hr === 0 || hr === null);
              const isCrit = effectiveVitalsOnline && hr !== null && !isMisaligned && !isCalibrating && (hr > 130 || hr < 50);
              const isWarn = effectiveVitalsOnline && hr !== null && !isMisaligned && !isCalibrating && (hr > 100 || hr < 60) && !isCrit;

              let statusText = 'Normal';
              let statusBadge = 'bg-emerald-50 text-emerald-900 border-emerald-200';
              if (!effectiveVitalsOnline) {
                statusText = 'Offline';
                statusBadge = 'bg-slate-100 text-slate-500 border-slate-200';
              } else if (isCalibrating) {
                statusText = 'Acquiring...';
                statusBadge = 'bg-cyan-50 text-cyan-800 border-cyan-300 animate-pulse';
              } else if (isObstructed) {
                statusText = 'Obstructed';
                statusBadge = 'bg-rose-50 text-rose-900 border-rose-300';
              } else if (isMisaligned) {
                statusText = 'Check Placement';
                statusBadge = 'bg-amber-50 text-amber-900 border-amber-300';
              } else if (isCrit) {
                statusText = 'Critical';
                statusBadge = 'bg-rose-50 text-rose-900 border-rose-300';
              } else if (isWarn) {
                statusText = 'Elevated';
                statusBadge = 'bg-amber-50 text-amber-950 border-amber-300';
              }

              return (
                <Card className={`bg-white/95 backdrop-blur-sm border shadow-xs hover:-translate-y-0.5 hover:shadow-md transition-all rounded-2xl overflow-hidden ${isMisaligned ? 'border-amber-300 ring-1 ring-amber-300/50' : isCalibrating ? 'border-cyan-300 ring-1 ring-cyan-200/50' : 'border-teal-100/90 hover:border-teal-300'}`}>
                  <CardContent className="p-3.5 sm:p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="p-1.5 rounded-lg bg-rose-50 border border-rose-200/70 text-rose-600">
                          <Heart className="w-4 h-4 fill-rose-500/20" />
                        </div>
                        <span className="text-[10px] sm:text-xs font-bold text-slate-700 uppercase tracking-tight">Heart Rate</span>
                      </div>
                      <span className={`flex h-2 w-2 rounded-full ${!effectiveVitalsOnline ? 'bg-slate-300' : isCalibrating ? 'bg-cyan-500 animate-ping' : isMisaligned ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500 alaga-streaming-radar'}`} title={!effectiveVitalsOnline ? 'Offline' : isCalibrating ? 'Acquiring Vitals...' : isMisaligned ? 'Sensor Misaligned / Check Probe' : 'Live Streaming'} />
                    </div>

                    {isCalibrating ? (
                      <div className="py-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Loader2 className="w-4 h-4 text-cyan-600 animate-spin shrink-0" />
                          <span className="text-sm font-bold text-cyan-900 alaga-ecg-wave">
                            Acquiring...
                          </span>
                        </div>
                        <p className="text-[10px] text-cyan-700 font-medium">Warming up sensor (3–5s)</p>
                      </div>
                    ) : isMisaligned ? (
                      <div className="py-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 animate-bounce" />
                          <span className="text-sm sm:text-base font-black text-amber-900">
                            {isObstructed ? 'Obstructed' : 'Misaligned'}
                          </span>
                        </div>
                        <p className="text-[10px] text-amber-700 font-medium">{isObstructed ? 'Non-skin surface detected' : 'Reposition probe on skin'}</p>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1.5 pt-0.5">
                        <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                          {!effectiveVitalsOnline ? '--' : (hr !== null ? `${hr}` : '--')}
                        </span>
                        <span className="text-xs font-medium text-slate-500">bpm</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <Badge variant="outline" className={`text-[9px] sm:text-[10px] px-1.5 py-0.5 font-bold uppercase tracking-wider ${statusBadge}`}>
                        {statusText}
                      </Badge>
                      <span className="text-[10px] font-semibold text-slate-500 hidden sm:inline">60-100 bpm</span>
                    </div>

                    {/* Micro-range bar */}
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${isCalibrating ? 'alaga-calibrating-shimmer w-full' : isCrit ? 'bg-rose-500' : isWarn ? 'bg-amber-500' : effectiveVitalsOnline && !isMisaligned ? 'bg-gradient-to-r from-teal-500 to-emerald-500' : 'bg-slate-200'}`}
                        style={{ width: isCalibrating ? '100%' : (effectiveVitalsOnline && hr && !isMisaligned ? `${Math.min(100, Math.max(15, (hr / 160) * 100))}%` : '0%') }}
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

            {/* Body Temperature Card */}
            {(() => {
              const pairedDevs = ((patient as any).paired_devices || (patient as any).devices || []) as any[];
              const isDevOnline = !!((patient as any).is_online ?? (patient as any).isOnline ?? patient.deviceConnected);
              const isVitalsOnline = (patient as any).is_vitals_online !== undefined 
                ? !!(patient as any).is_vitals_online 
                : pairedDevs.some((d: any) => (d.status === 'ACTIVE' || d.is_online) && (String(d.serial_number || '').startsWith('VS-') || String(d.device_name || '').toLowerCase().includes('vital')));
              const effectiveVitalsOnline = isVitalsOnline || (pairedDevs.length === 0 && isDevOnline);

              const temp = latestVital ? latestVital.temperature : null;
              const hr = latestVital ? Math.round(latestVital.heartRate) : null;
              const sp = latestVital ? Math.round(latestVital.spo2) : null;
              const isFingerOnSensor = !!(latestTelem?.finger_detected);
              const isCalibrating = effectiveVitalsOnline && isFingerOnSensor && (hr === 0 || hr === null);
              const isObstructed = effectiveVitalsOnline && !isCalibrating && !!(latestTelem?.is_obstructed || (latestVital as any)?.is_obstructed) && (hr === 0 || hr === null);
              const isMisaligned = effectiveVitalsOnline && !isCalibrating && (temp === 0 || temp === null || temp <= 30.0 || hr === 0 || hr === null || sp === 0 || sp === null);
              const isCrit = effectiveVitalsOnline && temp !== null && !isMisaligned && !isCalibrating && (temp > 38.5 || temp < 35.0);
              const isWarn = effectiveVitalsOnline && temp !== null && !isMisaligned && !isCalibrating && (temp > 37.5 || temp < 36.0) && !isCrit;

              let statusText = 'Normal';
              let statusBadge = 'bg-emerald-50 text-emerald-900 border-emerald-200';
              if (!effectiveVitalsOnline) {
                statusText = 'Offline';
                statusBadge = 'bg-slate-100 text-slate-500 border-slate-200';
              } else if (isCalibrating) {
                statusText = 'Calibrating...';
                statusBadge = 'bg-cyan-50 text-cyan-800 border-cyan-300 animate-pulse';
              } else if (isObstructed) {
                statusText = 'Obstructed';
                statusBadge = 'bg-rose-50 text-rose-900 border-rose-300';
              } else if (isMisaligned) {
                statusText = 'Check Placement';
                statusBadge = 'bg-amber-50 text-amber-900 border-amber-300';
              } else if (isCrit) {
                statusText = temp > 38.5 ? 'Fever / High' : 'Hypothermia';
                statusBadge = 'bg-rose-50 text-rose-900 border-rose-300';
              } else if (isWarn) {
                statusText = 'Elevated';
                statusBadge = 'bg-amber-50 text-amber-950 border-amber-300';
              }

              return (
                <Card className={`bg-white/95 backdrop-blur-sm border shadow-xs hover:-translate-y-0.5 hover:shadow-md transition-all rounded-2xl overflow-hidden ${isMisaligned ? 'border-amber-300 ring-1 ring-amber-300/50' : isCalibrating ? 'border-cyan-300 ring-1 ring-cyan-200/50' : 'border-teal-100/90 hover:border-teal-300'}`}>
                  <CardContent className="p-3.5 sm:p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="p-1.5 rounded-lg bg-amber-50 border border-amber-200/70 text-amber-600">
                          <Thermometer className="w-4 h-4 fill-amber-500/20" />
                        </div>
                        <span className="text-[10px] sm:text-xs font-bold text-slate-700 uppercase tracking-tight">Body Temp</span>
                      </div>
                      <span className={`flex h-2 w-2 rounded-full ${!effectiveVitalsOnline ? 'bg-slate-300' : isCalibrating ? 'bg-cyan-500 animate-ping' : isMisaligned ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500 alaga-streaming-radar'}`} title={!effectiveVitalsOnline ? 'Offline' : isCalibrating ? 'Stabilizing Temperature Sensor...' : isMisaligned ? 'Sensor Misaligned / Check Probe' : 'Live Streaming'} />
                    </div>

                    {isCalibrating ? (
                      <div className="py-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Loader2 className="w-4 h-4 text-cyan-600 animate-spin shrink-0" />
                          <span className="text-sm font-bold text-cyan-900 alaga-ecg-wave">
                            Calibrating...
                          </span>
                        </div>
                        <p className="text-[10px] text-cyan-700 font-medium">Stabilizing probe contact</p>
                      </div>
                    ) : isMisaligned ? (
                      <div className="py-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 animate-bounce" />
                          <span className="text-sm sm:text-base font-black text-amber-900">
                            {isObstructed ? 'Obstructed' : 'Misaligned'}
                          </span>
                        </div>
                        <p className="text-[10px] text-amber-700 font-medium">{isObstructed ? 'Non-skin surface detected' : 'Reposition probe on skin'}</p>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1.5 pt-0.5">
                        <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                          {!effectiveVitalsOnline ? '--' : (temp !== null ? temp.toFixed(1) : '--')}
                        </span>
                        <span className="text-xs font-medium text-slate-500">°C</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <Badge variant="outline" className={`text-[9px] sm:text-[10px] px-1.5 py-0.5 font-bold uppercase tracking-wider ${statusBadge}`}>
                        {statusText}
                      </Badge>
                      <span className="text-[10px] font-semibold text-slate-500 hidden sm:inline">36.5-37.5°C</span>
                    </div>

                    {/* Micro-range bar */}
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${isCalibrating ? 'alaga-calibrating-shimmer w-full' : isCrit ? 'bg-rose-500' : isWarn ? 'bg-amber-500' : effectiveVitalsOnline && !isMisaligned ? 'bg-gradient-to-r from-teal-500 to-emerald-500' : 'bg-slate-200'}`}
                        style={{ width: isCalibrating ? '100%' : (effectiveVitalsOnline && temp && !isMisaligned ? `${Math.min(100, Math.max(15, ((temp - 34) / 7) * 100))}%` : '0%') }}
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

            {/* SpO2 Oxygen Saturation Card */}
            {(() => {
              const pairedDevs = ((patient as any).paired_devices || (patient as any).devices || []) as any[];
              const isDevOnline = !!((patient as any).is_online ?? (patient as any).isOnline ?? patient.deviceConnected);
              const isVitalsOnline = (patient as any).is_vitals_online !== undefined 
                ? !!(patient as any).is_vitals_online 
                : pairedDevs.some((d: any) => (d.status === 'ACTIVE' || d.is_online) && (String(d.serial_number || '').startsWith('VS-') || String(d.device_name || '').toLowerCase().includes('vital')));
              const effectiveVitalsOnline = isVitalsOnline || (pairedDevs.length === 0 && isDevOnline);

              const spo2 = latestVital ? Math.round(latestVital.spo2) : null;
              const isFingerOnSensor = !!(latestTelem?.finger_detected);
              const isCalibrating = effectiveVitalsOnline && isFingerOnSensor && (spo2 === 0 || spo2 === null);
              const isObstructed = effectiveVitalsOnline && !isCalibrating && !!(latestTelem?.is_obstructed || (latestVital as any)?.is_obstructed) && (spo2 === 0 || spo2 === null);
              const isMisaligned = effectiveVitalsOnline && !isCalibrating && (spo2 === 0 || spo2 === null);
              const isCrit = effectiveVitalsOnline && spo2 !== null && !isMisaligned && !isCalibrating && spo2 < 90;
              const isWarn = effectiveVitalsOnline && spo2 !== null && !isMisaligned && !isCalibrating && spo2 < 95 && !isCrit;

              let statusText = 'Optimal';
              let statusBadge = 'bg-emerald-50 text-emerald-900 border-emerald-200';
              if (!effectiveVitalsOnline) {
                statusText = 'Offline';
                statusBadge = 'bg-slate-100 text-slate-500 border-slate-200';
              } else if (isCalibrating) {
                statusText = 'Acquiring...';
                statusBadge = 'bg-cyan-50 text-cyan-800 border-cyan-300 animate-pulse';
              } else if (isObstructed) {
                statusText = 'Obstructed';
                statusBadge = 'bg-rose-50 text-rose-900 border-rose-300';
              } else if (isMisaligned) {
                statusText = 'Check Placement';
                statusBadge = 'bg-amber-50 text-amber-900 border-amber-300';
              } else if (isCrit) {
                statusText = 'Hypoxia';
                statusBadge = 'bg-rose-50 text-rose-900 border-rose-300';
              } else if (isWarn) {
                statusText = 'Low SpO₂';
                statusBadge = 'bg-amber-50 text-amber-950 border-amber-300';
              }

              return (
                <Card className={`bg-white/95 backdrop-blur-sm border shadow-xs hover:-translate-y-0.5 hover:shadow-md transition-all rounded-2xl overflow-hidden ${isMisaligned ? 'border-amber-300 ring-1 ring-amber-300/50' : isCalibrating ? 'border-cyan-300 ring-1 ring-cyan-200/50' : 'border-teal-100/90 hover:border-teal-300'}`}>
                  <CardContent className="p-3.5 sm:p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="p-1.5 rounded-lg bg-sky-50 border border-sky-200/70 text-sky-600">
                          <Activity className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] sm:text-xs font-bold text-slate-700 uppercase tracking-tight">SpO₂ Oxygen</span>
                      </div>
                      <span className={`flex h-2 w-2 rounded-full ${!effectiveVitalsOnline ? 'bg-slate-300' : isCalibrating ? 'bg-cyan-500 animate-ping' : isMisaligned ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500 alaga-streaming-radar'}`} title={!effectiveVitalsOnline ? 'Offline' : isCalibrating ? 'Detecting Pulse and Oxygen...' : isMisaligned ? 'Sensor Misaligned / Check Probe' : 'Live Streaming'} />
                    </div>

                    {isCalibrating ? (
                      <div className="py-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Loader2 className="w-4 h-4 text-cyan-600 animate-spin shrink-0" />
                          <span className="text-sm font-bold text-cyan-900 alaga-ecg-wave">
                            Acquiring...
                          </span>
                        </div>
                        <p className="text-[10px] text-cyan-700 font-medium">Detecting pulse signal (3–5s)</p>
                      </div>
                    ) : isMisaligned ? (
                      <div className="py-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 animate-bounce" />
                          <span className="text-sm sm:text-base font-black text-amber-900">
                            {isObstructed ? 'Obstructed' : 'Misaligned'}
                          </span>
                        </div>
                        <p className="text-[10px] text-amber-700 font-medium">{isObstructed ? 'Non-skin surface detected' : 'Reposition pulse probe'}</p>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1.5 pt-0.5">
                        <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                          {!effectiveVitalsOnline ? '--' : (spo2 !== null ? `${spo2}` : '--')}
                        </span>
                        <span className="text-xs font-medium text-slate-500">%</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <Badge variant="outline" className={`text-[9px] sm:text-[10px] px-1.5 py-0.5 font-bold uppercase tracking-wider ${statusBadge}`}>
                        {statusText}
                      </Badge>
                      <span className="text-[10px] font-semibold text-slate-500 hidden sm:inline">95-100%</span>
                    </div>

                    {/* Micro-range bar */}
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${isCalibrating ? 'alaga-calibrating-shimmer w-full' : isCrit ? 'bg-rose-500' : isWarn ? 'bg-amber-500' : effectiveVitalsOnline && !isMisaligned ? 'bg-gradient-to-r from-teal-500 to-emerald-500' : 'bg-slate-200'}`}
                        style={{ width: isCalibrating ? '100%' : (effectiveVitalsOnline && spo2 && !isMisaligned ? `${Math.min(100, Math.max(10, spo2))}%` : '0%') }}
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

            {/* Diaper Moisture Card */}
            {(() => {
              const pairedDevs = ((patient as any).paired_devices || (patient as any).devices || []) as any[];
              const isDevOnline = !!((patient as any).is_online ?? (patient as any).isOnline ?? patient.deviceConnected);
              const isMoistureOnline = (patient as any).is_moisture_online !== undefined 
                ? !!(patient as any).is_moisture_online 
                : pairedDevs.some((d: any) => (d.status === 'ACTIVE' || d.is_online) && (String(d.serial_number || '').startsWith('SD-') || String(d.device_name || '').toLowerCase().includes('diaper') || String(d.device_name || '').toLowerCase().includes('moisture') || (!String(d.serial_number || '').startsWith('VS-') && !String(d.device_name || '').toLowerCase().includes('vital'))));
              const effectiveMoistureOnline = isMoistureOnline || (pairedDevs.length === 0 && isDevOnline);

              const moisture = latestVital ? Math.round(latestVital.moistureLevel) : null;
              const isCalibrating = false;
              const isMisaligned = effectiveMoistureOnline && ((moisture !== null && moisture < 0) || (patient as any).is_diaper_unclipped === true || latestTelem?.is_diaper_unclipped === true || latestTelem?.tape_connected === false);
              const isWet = effectiveMoistureOnline && !isMisaligned && !isCalibrating && moisture !== null && moisture >= 70;
              const isDamp = effectiveMoistureOnline && !isMisaligned && !isCalibrating && moisture !== null && moisture >= 30 && !isWet;

              let statusText = 'Dry & Clean';
              let statusBadge = 'bg-emerald-50 text-emerald-900 border-emerald-200';
              if (!effectiveMoistureOnline) {
                statusText = 'Offline';
                statusBadge = 'bg-slate-100 text-slate-500 border-slate-200';
              } else if (isCalibrating) {
                statusText = 'Calibrating...';
                statusBadge = 'bg-cyan-50 text-cyan-800 border-cyan-300 animate-pulse';
              } else if (isMisaligned) {
                statusText = 'Disconnected';
                statusBadge = 'bg-amber-50 text-amber-900 border-amber-300';
              } else if (isWet) {
                statusText = 'Change Diaper';
                statusBadge = 'bg-rose-50 text-rose-900 border-rose-300';
              } else if (isDamp) {
                statusText = 'Damp';
                statusBadge = 'bg-amber-50 text-amber-950 border-amber-300';
              }

              return (
                <Card className={`bg-white/95 backdrop-blur-sm border shadow-xs hover:-translate-y-0.5 hover:shadow-md transition-all rounded-2xl overflow-hidden ${isMisaligned ? 'border-amber-300 ring-1 ring-amber-300/50' : isCalibrating ? 'border-cyan-300 ring-1 ring-cyan-200/50' : 'border-teal-100/90 hover:border-teal-300'}`}>
                  <CardContent className="p-3.5 sm:p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="p-1.5 rounded-lg bg-teal-50 border border-teal-200/70 text-teal-600">
                          <Droplets className="w-4 h-4 fill-teal-500/20" />
                        </div>
                        <span className="text-[10px] sm:text-xs font-bold text-slate-700 uppercase tracking-tight">Diaper Wetness</span>
                      </div>
                      <span className={`flex h-2 w-2 rounded-full ${!effectiveMoistureOnline ? 'bg-slate-300' : isCalibrating ? 'bg-cyan-500 animate-ping' : isMisaligned ? 'bg-amber-400 animate-pulse' : isWet ? 'bg-rose-500' : isDamp ? 'bg-amber-400' : 'bg-emerald-500 alaga-streaming-radar'}`} title={!effectiveMoistureOnline ? 'Offline' : isCalibrating ? 'Calibrating Smart Grid...' : isMisaligned ? '2-Pin Capacitive Tape Disconnected' : 'Live Streaming'} />
                    </div>

                    {isCalibrating ? (
                      <div className="py-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Loader2 className="w-4 h-4 text-cyan-600 animate-spin shrink-0" />
                          <span className="text-sm font-bold text-cyan-900 alaga-ecg-wave">
                            Calibrating...
                          </span>
                        </div>
                        <p className="text-[10px] text-cyan-700 font-medium">Smart diaper sensor ready</p>
                      </div>
                    ) : isMisaligned ? (
                      <div className="py-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 animate-bounce" />
                          <span className="text-sm sm:text-base font-black text-amber-900">
                            Disconnected
                          </span>
                        </div>
                        <p className="text-[10px] text-amber-700 font-medium">2-pin capacitive tape unplugged</p>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1.5 pt-0.5">
                        <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                          {!effectiveMoistureOnline ? '--' : (moisture !== null ? `${Math.max(0, moisture)}` : '0')}
                        </span>
                        <span className="text-xs font-medium text-slate-500">%</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <Badge variant="outline" className={`text-[9px] sm:text-[10px] px-1.5 py-0.5 font-bold uppercase tracking-wider ${statusBadge}`}>
                        {statusText}
                      </Badge>
                      <span className="text-[10px] font-semibold text-slate-500 hidden sm:inline">&lt; 30% Ideal</span>
                    </div>

                    {/* Micro-range bar */}
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${isCalibrating ? 'alaga-calibrating-shimmer w-full' : isWet ? 'bg-rose-500' : isDamp ? 'bg-amber-500' : effectiveMoistureOnline && !isMisaligned ? 'bg-gradient-to-r from-teal-500 to-emerald-500' : 'bg-slate-200'}`}
                        style={{ width: isCalibrating ? '100%' : (effectiveMoistureOnline && moisture !== null && !isMisaligned ? `${Math.min(100, Math.max(5, moisture))}%` : '0%') }}
                      />
                    </div>

                    {/* Diaper Changed Action Button */}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isResettingDiaper}
                      onClick={handleMarkDiaperChanged}
                      className="w-full mt-2 h-7 text-[10px] sm:text-[11px] font-bold bg-teal-50/80 hover:bg-teal-100/90 text-teal-800 border-teal-200/90 flex items-center justify-center gap-1.5 rounded-lg shadow-2xs transition-all hover:scale-[1.01]"
                      title="Confirm that the diaper was changed. Resets wetness to 0% DRY and recalibrates sensor baseline."
                    >
                      {isResettingDiaper ? (
                        <>
                          <Loader2 className="w-3 h-3 text-teal-600 animate-spin" />
                          <span>Resetting to Dry...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                          <span>Mark Diaper Changed (Reset)</span>
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })()}

          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Patient Info Card */}
            <Card className="md:col-span-1 border-slate-200 shadow-sm h-fit">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <User className="w-5 h-5 text-slate-500" /> Patient Details
                </CardTitle>
                {!isEditing && (patient.accessLevel === 'Edit' || patient.accessLevel === 'Admin' || !patient.accessLevel) && (
                  <Button variant="ghost" size="sm" onClick={handleStartEdit} className="h-8 text-xs text-teal-600 hover:text-teal-700 hover:bg-teal-50">
                    Edit
                  </Button>
                )}
              </CardHeader>
              {!isEditing ? (
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50/80 rounded-xl border border-slate-100">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Age</p>
                      <p className="text-sm font-black text-slate-800">{patient.age ? `${patient.age} yrs` : 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Date of Birth</p>
                      <p className="text-sm font-bold text-teal-700">
                        {formatBirthdateDisplay(patient.birthdate)}
                      </p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Ward / Room / Bed Location</p>
                    <p className="font-medium text-slate-800">
                      {[
                        (patient as any).baseline_data?.ward,
                        (patient as any).baseline_data?.room || patient.roomNumber,
                        (patient as any).baseline_data?.bed ? `Bed ${(patient as any).baseline_data.bed}` : null
                      ].filter(Boolean).join(' • ') || 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Primary Diagnosis</p>
                    <p className="font-medium text-slate-800">{patient.illness || (patient as any).baseline_data?.diagnosis || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Conditions</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {patient.medicalConditions && patient.medicalConditions.length > 0 ? (
                        patient.medicalConditions.map((c, i) => (
                          <Badge key={i} variant="secondary" className="text-xs mr-1">{c}</Badge>
                        ))
                      ) : (
                        <p className="text-sm text-slate-500">None</p>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Emergency Contact</p>
                    {(patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) ? (
                      typeof (patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) === 'string' ? (
                        <p className="font-medium text-slate-800">{(patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) as string}</p>
                      ) : (
                        <div>
                          <p className="font-medium text-slate-800">{((patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) as any).name}</p>
                          {(((patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) as any).relationship || ((patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) as any).phone) && (
                            <p className="text-sm text-slate-600">
                              {((patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) as any).relationship || ''} {((patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) as any).relationship && ((patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) as any).phone ? '•' : ''} {((patient.emergencyContact || (patient as any).baseline_data?.emergencyContact) as any).phone || ''}
                            </p>
                          )}
                        </div>
                      )
                    ) : <p className="text-sm">N/A</p>}
                  </div>
                  {(patient as any).baseline_data?.careNotes && (
                    <div>
                      <p className="text-xs text-slate-400">Clinical / Bedside Care Notes</p>
                      <p className="text-sm text-slate-700">{(patient as any).baseline_data.careNotes}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-slate-400">Assigned Caregiver</p>
                    <div className="flex items-center gap-2 mt-1">
                      {(() => {
                        const name = caregiverName || patient.assignedCaregiverName || (patient as any).assigned_caregiver_name || ((patient as any).caregivers?.[0]?.username) || ((patient as any).caregivers?.[0]?.name) || 'Unassigned';
                        const initial = (name && name !== 'Unassigned' ? name[0] : 'U').toUpperCase();
                        return (
                          <>
                            <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 text-xs font-bold">
                              {initial}
                            </div>
                            <p className="text-sm font-medium">{name}</p>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </CardContent>
              ) : (
                <CardContent className="space-y-3.5">
                  {/* Locked Identifying Details Banner */}
                  <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Locked Identity (Read-Only)</span>
                      <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 bg-white text-slate-500 border-slate-300">Immutable</Badge>
                    </div>
                    <p className="text-xs font-bold text-slate-700">{patient.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {patient.age ? `${patient.age} yrs` : 'N/A'} • DOB: {formatBirthdateDisplay(patient.birthdate)}
                      {(patient as any).baseline_data?.gender ? ` • ${(patient as any).baseline_data.gender}` : ''}
                    </p>
                  </div>

                  <div className="space-y-1 relative">
                    <label className="text-xs font-semibold text-slate-500">Ward Name</label>
                    <Input
                      value={editWard}
                      onChange={e => {
                        setEditWard(e.target.value);
                        setEditRoom('');
                        setEditBed('');
                        setShowWardSuggestions(true);
                      }}
                      onFocus={() => setShowWardSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowWardSuggestions(false), 200)}
                      placeholder="Select registered Ward..."
                      className="h-8 text-sm"
                    />
                    {editTopology.length > 0 && showWardSuggestions && (
                      <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-50 max-h-36 overflow-y-auto">
                        {editWardSuggestions.map((w, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onMouseDown={e => {
                              e.preventDefault();
                              setEditWard(w.name);
                              setEditRoom('');
                              setEditBed('');
                              setShowWardSuggestions(false);
                            }}
                            className="w-full text-left px-3 py-1.5 text-xs hover:bg-teal-50 text-slate-700 flex items-center justify-between"
                          >
                            <span className="font-semibold">{w.name}</span>
                            <span className="text-[10px] text-slate-400">{w.rooms?.length || 0} room(s)</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1 relative">
                      <label className="text-xs font-semibold text-slate-500">Room Name</label>
                      <Input
                        value={editRoom}
                        onChange={e => {
                          setEditRoom(e.target.value);
                          setEditBed('');
                          setShowRoomSuggestions(true);
                        }}
                        onFocus={() => setShowRoomSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowRoomSuggestions(false), 200)}
                        placeholder="Select Room..."
                        className="h-8 text-sm"
                      />
                      {editTopology.length > 0 && showRoomSuggestions && (
                        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-50 max-h-36 overflow-y-auto">
                          {editRoomSuggestions.map((r, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onMouseDown={e => {
                                e.preventDefault();
                                setEditRoom(r.name);
                                setEditBed('');
                                setShowRoomSuggestions(false);
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs hover:bg-teal-50 text-slate-700 flex items-center justify-between"
                            >
                              <span className="font-semibold">{r.name}</span>
                              <span className="text-[10px] text-slate-400">{r.beds?.length || 0} bed(s)</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1 relative">
                      <label className="text-xs font-semibold text-slate-500">Bed Name</label>
                      <Input
                        value={editBed}
                        onChange={e => {
                          setEditBed(e.target.value);
                          setShowBedSuggestions(true);
                        }}
                        onFocus={() => setShowBedSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowBedSuggestions(false), 200)}
                        placeholder="Select Bed..."
                        className="h-8 text-sm"
                      />
                      {editTopology.length > 0 && showBedSuggestions && (
                        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-50 max-h-36 overflow-y-auto">
                          {editBedSuggestions.map((b, idx) => {
                            const patIdNum = Number(String((patient as any).patient_id || patient.id).replace(/\D/g, ''));
                            const isOccupiedByOther = b.patientId !== null && Number(b.patientId) !== patIdNum;
                            return (
                              <button
                                key={idx}
                                type="button"
                                disabled={isOccupiedByOther}
                                onMouseDown={e => {
                                  e.preventDefault();
                                  if (!isOccupiedByOther) {
                                    setEditBed(b.name);
                                    setShowBedSuggestions(false);
                                  }
                                }}
                                className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between ${
                                  isOccupiedByOther ? 'text-slate-400 bg-slate-50 cursor-not-allowed' : 'hover:bg-teal-50 text-slate-700'
                                }`}
                              >
                                <span className="font-semibold">{b.name}</span>
                                <span className={`text-[10px] font-semibold ${isOccupiedByOther ? 'text-rose-500' : 'text-emerald-600'}`}>
                                  {isOccupiedByOther ? 'Occupied' : 'Available'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-500">Primary Diagnosis</label>
                    <Input 
                      value={editIllness} 
                      onChange={e => setEditIllness(e.target.value)} 
                      placeholder="e.g. Hypertension"
                      className="h-8 text-sm" 
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-500">Conditions (comma-separated)</label>
                    <Input 
                      value={editConditions} 
                      onChange={e => setEditConditions(e.target.value)} 
                      placeholder="e.g. Diabetes, Asthma"
                      className="h-8 text-sm" 
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-500">Emergency Contact</label>
                    <Input 
                      value={editEmergencyContact} 
                      onChange={e => setEditEmergencyContact(e.target.value)} 
                      placeholder="e.g. Juan Santos (Son) - +63 912 345 6789"
                      className="h-8 text-sm" 
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-500">Clinical / Bedside Care Notes</label>
                    <Input 
                      value={editCareNotes} 
                      onChange={e => setEditCareNotes(e.target.value)} 
                      placeholder="e.g. Reposition every 2h, Fall risk"
                      className="h-8 text-sm" 
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button onClick={handleSaveEdit} disabled={isSaving} className="flex-1 h-8 text-xs bg-teal-600 hover:bg-teal-700 text-white font-medium">
                      {isSaving ? 'Saving...' : 'Save'}
                    </Button>
                    <Button onClick={() => setIsEditing(false)} variant="outline" className="flex-1 h-8 text-xs">
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              )}
            </Card>

            {/* AI Suggestions / Status */}
            <div className="md:col-span-2 space-y-6">
              <Card className="border-slate-200 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-slate-500" /> AI Insights & Care Requirements
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {getSuggestedDiagnosis().map((suggestion, idx) => (
                      <div key={idx} className="flex items-start gap-3 p-3 rounded-lg border border-teal-100 bg-teal-50/50">
                        <AlertCircle className="w-5 h-5 mt-0.5 text-teal-600" />
                        <p className="text-sm text-slate-700">{suggestion}</p>
                      </div>
                    ))}
                    {getSuggestedDiagnosis().length === 0 && <p className="text-sm text-slate-500">No active alerts or suggestions at this time.</p>}
                  </div>
                </CardContent>
              </Card>

              {/* Device Battery Status (Mini) */}
              <div className="grid grid-cols-3 gap-4">
                <div className={`p-3 rounded-lg border flex flex-col items-center justify-center text-center ${patient.deviceConnected ? 'bg-white border-slate-200' : 'bg-slate-50'}`}>
                  {patient.deviceConnected ? <Wifi className="w-5 h-5 text-emerald-500 mb-1" /> : <WifiOff className="w-5 h-5 text-slate-400 mb-1" />}
                  <p className="text-xs font-semibold text-slate-600">Main Controller</p>
                  <p className={`text-xs ${patient.deviceBattery < 20 ? 'text-red-500' : 'text-emerald-600'}`}>{patient.deviceBattery}% Battery</p>
                </div>
                <div className={`p-3 rounded-lg border flex flex-col items-center justify-center text-center ${patient.hrDeviceConnected ? 'bg-white border-slate-200' : 'bg-slate-50'}`}>
                  <Heart className="w-5 h-5 text-rose-400 mb-1" />
                  <p className="text-xs font-semibold text-slate-600">HR Monitor</p>
                  <p className={`text-xs ${patient.hrDeviceBattery && patient.hrDeviceBattery < 20 ? 'text-red-500' : 'text-emerald-600'}`}>{patient.hrDeviceBattery}% Battery</p>
                </div>
                <div className={`p-3 rounded-lg border flex flex-col items-center justify-center text-center ${patient.diaperDeviceConnected ? 'bg-white border-slate-200' : 'bg-slate-50'}`}>
                  <Droplets className="w-5 h-5 text-blue-400 mb-1" />
                  <p className="text-xs font-semibold text-slate-600">Diaper Sensor</p>
                  <p className={`text-xs ${patient.diaperDeviceBattery && patient.diaperDeviceBattery < 20 ? 'text-red-500' : 'text-emerald-600'}`}>{patient.diaperDeviceBattery}% Battery</p>
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB: VITALS */}
        <TabsContent value="vitals" className="mt-6">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <CardTitle>Vital Signs History</CardTitle>
                  <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    LIVE STREAMING
                  </span>
                </div>
                <div className="flex gap-2">
                  {(['day', 'week', 'month'] as const).map(range => (
                    <Button
                      key={range}
                      size="sm"
                      variant={timeRange === range ? 'default' : 'outline'}
                      onClick={() => setTimeRange(range)}
                      className={timeRange === range ? 'bg-accent text-accent-foreground hover:bg-accent/90 cursor-pointer capitalize font-semibold' : 'cursor-pointer capitalize'}
                    >
                      {range === 'day' ? 'Day (24h)' : range === 'week' ? 'Week (7d)' : 'Month (30d)'}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-8">
              {/* Heart Rate */}
              <div className="h-[230px]">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
                    Heart Rate (bpm)
                  </h4>
                  <span className="text-xs font-bold text-red-600">
                    {chartData.length > 0 ? `${chartData[chartData.length - 1].heartRate} BPM` : '--'}
                  </span>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorHr" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="time" fontSize={11} tickLine={false} axisLine={false} stroke="#94a3b8" />
                    <YAxis domain={[40, 160]} fontSize={11} tickLine={false} axisLine={false} stroke="#94a3b8" />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    <Area type="monotone" dataKey="heartRate" stroke="#ef4444" fillOpacity={1} fill="url(#colorHr)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* SpO2 Blood Oxygen */}
              <div className="h-[230px]">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                    Blood Oxygen (SpO2 %)
                  </h4>
                  <span className="text-xs font-bold text-blue-600">
                    {chartData.length > 0 ? `${chartData[chartData.length - 1].spo2}%` : '--'}
                  </span>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorSpo2" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="time" fontSize={11} tickLine={false} axisLine={false} stroke="#94a3b8" />
                    <YAxis domain={[85, 100]} fontSize={11} tickLine={false} axisLine={false} stroke="#94a3b8" />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    <Area type="monotone" dataKey="spo2" stroke="#3b82f6" fillOpacity={1} fill="url(#colorSpo2)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Temperature */}
              <div className="h-[230px]">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                    Body Temperature (°C)
                  </h4>
                  <span className="text-xs font-bold text-amber-600">
                    {chartData.length > 0 ? `${chartData[chartData.length - 1].temperature}°C` : '--'}
                  </span>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="time" fontSize={11} tickLine={false} axisLine={false} stroke="#94a3b8" />
                    <YAxis domain={[34, 41]} fontSize={11} tickLine={false} axisLine={false} stroke="#94a3b8" />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    <Line type="monotone" dataKey="temperature" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Diaper Wetness */}
              <div className="h-[230px]">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                    Diaper Wetness (%)
                  </h4>
                  <span className="text-xs font-bold text-emerald-600">
                    {chartData.length > 0 ? `${chartData[chartData.length - 1].moisture}%` : '--'}
                  </span>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorMoist" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="time" fontSize={11} tickLine={false} axisLine={false} stroke="#94a3b8" />
                    <YAxis domain={[0, 100]} fontSize={11} tickLine={false} axisLine={false} stroke="#94a3b8" />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    <Area type="monotone" dataKey="moisture" stroke="#10b981" fillOpacity={1} fill="url(#colorMoist)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB: DIAPER */}
        <TabsContent value="diaper" className="mt-6">
          <SmartDiaperEvents />
        </TabsContent>

        {/* TAB: LOGS */}
        <TabsContent value="logs" className="mt-6">
          <CareLogs patientId={patient.id} />
        </TabsContent>

        {/* TAB: ALERTS */}
        <TabsContent value="alerts" className="mt-6">
          <AlertHistory patientId={patient.id} />
        </TabsContent>

      </Tabs>
    </div>
  );
};
